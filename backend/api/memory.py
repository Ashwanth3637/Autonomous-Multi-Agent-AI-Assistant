"""Memory management API endpoints."""
from typing import Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from backend.memory.long_term import long_term_memory

router = APIRouter()


class MemoryCreateRequest(BaseModel):
    content: str = Field(..., min_length=1)
    category: str = "general"
    source: str = "user"
    user_id: str = "default"


class MemoryUpdateRequest(BaseModel):
    content: str = Field(..., min_length=1)
    category: Optional[str] = None


@router.get("/memory")
async def get_memories(user_id: str = "default", q: Optional[str] = None, category: Optional[str] = None):
    try:
        if q:
            items = await long_term_memory.search_memories(query=q, user_id=user_id)
        else:
            items = await long_term_memory.list_memories(user_id=user_id, category=category)
        return {"memories": items}
    except Exception as exc:
        return {"memories": [], "error": str(exc)}


@router.post("/memory")
async def create_memory(req: MemoryCreateRequest):
    try:
        item = await long_term_memory.add_memory(
            content=req.content,
            category=req.category,
            source=req.source,
            user_id=req.user_id,
        )
        return {"memory": item}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.put("/memory/{memory_id}")
async def update_memory(memory_id: str, req: MemoryUpdateRequest):
    try:
        item = await long_term_memory.update_memory(memory_id, content=req.content, category=req.category)
        if not item:
            raise HTTPException(status_code=404, detail="Memory not found")
        return {"memory": item}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.delete("/memory/{memory_id}")
async def delete_memory(memory_id: str):
    deleted = await long_term_memory.delete_memory(memory_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Memory not found")
    return {"deleted": True, "id": memory_id}
