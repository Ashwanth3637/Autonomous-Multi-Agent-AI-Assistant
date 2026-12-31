"""Local document intelligence service for uploading, extracting, and chunking documents."""
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List
from backend.config import settings
from backend.memory.redis_client import redis_manager

SUPPORTED_EXTENSIONS = {".txt", ".md", ".csv", ".json", ".pdf", ".docx"}


class DocumentService:
    INDEX_KEY = "docs:index"

    def _key(self, doc_id: str) -> str:
        return f"docs:item:{doc_id}"

    def extract_text(self, file_path: Path) -> str:
        ext = file_path.suffix.lower()
        if ext in {".txt", ".md", ".csv", ".json"}:
            return file_path.read_text(encoding="utf-8", errors="replace")
        if ext == ".pdf":
            try:
                import pypdf  # type: ignore
                reader = pypdf.PdfReader(str(file_path))
                return "\n".join(page.extract_text() or "" for page in reader.pages)
            except ImportError:
                raise ValueError("PDF extraction requires 'pypdf'. Upload TXT/MD/CSV/JSON or install pypdf.")
        if ext == ".docx":
            try:
                import docx  # type: ignore
                doc = docx.Document(str(file_path))
                return "\n".join(p.text for p in doc.paragraphs)
            except ImportError:
                raise ValueError("DOCX extraction requires 'python-docx'. Upload TXT/MD/CSV/JSON or install python-docx.")
        raise ValueError(f"Unsupported file type: {ext}")

    async def save_document(self, filename: str, raw_bytes: bytes, user_id: str = "default") -> Dict[str, Any]:
        ext = Path(filename).suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            raise ValueError(f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(SUPPORTED_EXTENSIONS))}")

        safe_name = Path(filename).name
        dest = settings.workspace_path / "uploads" / safe_name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(raw_bytes)

        text = self.extract_text(dest)
        chunks = [text[i:i + 1200] for i in range(0, len(text), 1200)] if text else []

        doc_id = str(uuid.uuid4())
        record = {
            "id": doc_id,
            "user_id": user_id,
            "filename": safe_name,
            "size_bytes": len(raw_bytes),
            "char_count": len(text),
            "chunk_count": len(chunks),
            "preview": text[:400],
            "chunks": chunks[:20],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        client = redis_manager.get_client()
        await client.set(self._key(doc_id), json.dumps(record))
        await client.sadd(self.INDEX_KEY, doc_id)
        return {k: v for k, v in record.items() if k != "chunks"}

    async def list_documents(self, user_id: str = "default") -> List[Dict[str, Any]]:
        client = redis_manager.get_client()
        ids = await client.smembers(self.INDEX_KEY)
        docs: List[Dict[str, Any]] = []
        for did in ids:
            raw = await client.get(self._key(did))
            if raw:
                item = json.loads(raw)
                if item.get("user_id") == user_id:
                    docs.append({k: v for k, v in item.items() if k != "chunks"})
        return docs

    async def delete_document(self, doc_id: str) -> bool:
        client = redis_manager.get_client()
        deleted = await client.delete(self._key(doc_id))
        await client.srem(self.INDEX_KEY, doc_id)
        return bool(deleted)


document_service = DocumentService()
