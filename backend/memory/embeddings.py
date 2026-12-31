"""Embedding generation via Ollama and cosine similarity search."""
import math
from typing import List, Sequence
from backend.models.ollama_provider import OllamaProvider


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


async def generate_embedding(text: str) -> List[float]:
    provider = OllamaProvider()
    try:
        return await provider.embed(text)
    except Exception:
        return []
