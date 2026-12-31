"""Long-term persistent memory in Redis with semantic search and sensitivity filtering."""
import hashlib
import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from backend.memory.redis_client import redis_manager
from backend.memory.embeddings import generate_embedding, cosine_similarity

SENSITIVE_PATTERNS = [
    re.compile(r"(api[_-]?key|password|secret|token)\s*[:=]\s*\S+", re.IGNORECASE),
    re.compile(r"sk-[a-zA-Z0-9]{20,}"),
]


def contains_sensitive_data(text: str) -> bool:
    return any(p.search(text) for p in SENSITIVE_PATTERNS)


def normalize_text(text: str) -> str:
    t = text.strip().lower()
    t = t.replace("favourite", "favorite").replace("colour", "color")
    return t


_CMD_PREFIX_RE = re.compile(
    r"^(?:please\s+)?(?:remember|save|note|keep in mind|don't forget)\s+(?:that\s+)?",
    re.IGNORECASE,
)
_GREETING_RE = re.compile(
    r"^(?:hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|ok|okay|bye)[\s!.,]*$",
    re.IGNORECASE,
)
_QUESTION_RE = re.compile(
    r"^(?:what|who|where|when|why|how|do you|can you|could you|is my|are you)\b",
    re.IGNORECASE,
)
_PREF_KEY_RE = re.compile(
    r"(?:my\s+)?((?:favorite|preferred)\s+[a-z][a-z\s]{1,35}?|name|nickname|timezone|language|email)\s+(?:is|=|:)\s+.+",
    re.IGNORECASE,
)


_UPDATE_TO_RE = re.compile(
    r"^(?:please\s+)?(?:update|change|set)\s+(?:my\s+)?(.+?)\s+to\s+(.+)$",
    re.IGNORECASE,
)


def clean_memory_statement(text: str) -> str:
    t = text.strip()
    m = _UPDATE_TO_RE.match(t)
    if m:
        return f"My {m.group(1).strip()} is {m.group(2).strip()}"
    cleaned = _CMD_PREFIX_RE.sub("", t).strip()
    return cleaned[0].upper() + cleaned[1:] if cleaned else t


def is_irrelevant_memory(text: str) -> bool:
    t = text.strip()
    if not t or _GREETING_RE.match(t):
        return True
    if t.endswith("?") or _QUESTION_RE.match(t):
        return True
    return False


def extract_preference_key(text: str) -> Optional[str]:
    m = _PREF_KEY_RE.search(normalize_text(text))
    if not m:
        return None
    return re.sub(r"\s+", "_", m.group(1).strip())


class LongTermMemory:
    INDEX_KEY = "ltm:index"

    def _item_key(self, memory_id: str) -> str:
        return f"ltm:item:{memory_id}"

    def _hash_text(self, text: str) -> str:
        return hashlib.sha256(normalize_text(text).encode("utf-8")).hexdigest()

    async def add_memory(
        self,
        content: str,
        category: str = "general",
        source: str = "user",
        user_id: str = "default",
    ) -> Dict[str, Any]:
        if contains_sensitive_data(content):
            raise ValueError("Refused to store sensitive credentials or API keys in long-term memory.")
        if is_irrelevant_memory(content):
            raise ValueError("Refused to store greeting or question as long-term memory.")

        cleaned_content = clean_memory_statement(content)
        client = redis_manager.get_client()
        content_hash = self._hash_text(cleaned_content)
        pref_key = extract_preference_key(cleaned_content) if category in ("preference", "general", "fact") else None

        # Duplicate & canonical preference update prevention
        existing_ids = await client.smembers(self.INDEX_KEY)
        for mid in existing_ids:
            raw = await client.get(self._item_key(mid))
            if not raw:
                continue
            item = json.loads(raw)
            if item.get("user_id") != user_id:
                continue
            if item.get("content_hash") == content_hash:
                return item
            if pref_key and item.get("preference_key") == pref_key:
                history = item.get("history", [])
                history.append({"content": item.get("content"), "replaced_at": datetime.now(timezone.utc).isoformat()})
                item["history"] = history
                item["content"] = cleaned_content
                item["content_hash"] = content_hash
                item["embedding"] = await generate_embedding(cleaned_content)
                item["updated_at"] = datetime.now(timezone.utc).isoformat()
                await client.set(self._item_key(item["id"]), json.dumps(item))
                return item

        memory_id = str(uuid.uuid4())
        embedding = await generate_embedding(cleaned_content)
        record = {
            "id": memory_id,
            "user_id": user_id,
            "content": cleaned_content,
            "content_hash": content_hash,
            "preference_key": pref_key,
            "category": category,
            "source": source,
            "embedding": embedding,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await client.set(self._item_key(memory_id), json.dumps(record))
        await client.sadd(self.INDEX_KEY, memory_id)
        return record

    async def list_memories(self, user_id: str = "default", category: Optional[str] = None) -> List[Dict[str, Any]]:
        client = redis_manager.get_client()
        ids = await client.smembers(self.INDEX_KEY)
        results: List[Dict[str, Any]] = []
        for mid in ids:
            raw = await client.get(self._item_key(mid))
            if not raw:
                continue
            item = json.loads(raw)
            if item.get("user_id") != user_id:
                continue
            if category and item.get("category") != category:
                continue
            item_copy = {k: v for k, v in item.items() if k != "embedding"}
            results.append(item_copy)
        results.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return results

    async def search_memories(self, query: str, user_id: str = "default", top_k: int = 5) -> List[Dict[str, Any]]:
        client = redis_manager.get_client()
        ids = await client.smembers(self.INDEX_KEY)
        query_emb = await generate_embedding(query)
        scored: List[Dict[str, Any]] = []
        query_lower = normalize_text(query)

        for mid in ids:
            raw = await client.get(self._item_key(mid))
            if not raw:
                continue
            item = json.loads(raw)
            if item.get("user_id") != user_id:
                continue

            score = 0.0
            content_lower = normalize_text(item.get("content", ""))
            if query_emb and item.get("embedding"):
                score = cosine_similarity(query_emb, item["embedding"])
            elif query_lower in content_lower:
                score = 0.9
            else:
                q_words = {w.strip("?.!,") for w in query_lower.split() if len(w.strip("?.!,")) > 2}
                c_words = {w.strip("?.!,") for w in content_lower.split() if len(w.strip("?.!,")) > 2}
                if q_words and c_words:
                    overlap = len(q_words & c_words) / max(len(q_words), 1)
                    score = overlap

            if score > 0.15 or query_lower in content_lower:
                item_copy = {k: v for k, v in item.items() if k != "embedding"}
                item_copy["score"] = round(score, 4)
                scored.append(item_copy)

        scored.sort(key=lambda x: x.get("score", 0.0), reverse=True)
        return scored[:top_k]

    async def update_memory(self, memory_id: str, content: str, category: Optional[str] = None) -> Optional[Dict[str, Any]]:
        if contains_sensitive_data(content):
            raise ValueError("Refused to store sensitive credentials or API keys.")
        client = redis_manager.get_client()
        raw = await client.get(self._item_key(memory_id))
        if not raw:
            return None
        item = json.loads(raw)
        cleaned = clean_memory_statement(content)
        item["content"] = cleaned
        item["content_hash"] = self._hash_text(cleaned)
        item["preference_key"] = extract_preference_key(cleaned) or item.get("preference_key")
        if category:
            item["category"] = category
        item["embedding"] = await generate_embedding(cleaned)
        item["updated_at"] = datetime.now(timezone.utc).isoformat()
        await client.set(self._item_key(memory_id), json.dumps(item))
        return {k: v for k, v in item.items() if k != "embedding"}

    async def delete_memory(self, memory_id: str) -> bool:
        client = redis_manager.get_client()
        deleted = await client.delete(self._item_key(memory_id))
        await client.srem(self.INDEX_KEY, memory_id)
        return bool(deleted)


long_term_memory = LongTermMemory()
