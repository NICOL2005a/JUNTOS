from fastapi import APIRouter, Depends, Query

from app.core.auth import CurrentUser, get_current_user
from app.schemas.models import MapEtaRequest, MapEtaResponse
from app.services.maps_service import calculate_eta, geocode_place

router = APIRouter(prefix="/maps", tags=["Mapa y ETA"])


@router.post("/eta", response_model=MapEtaResponse)
async def get_eta(
    payload: MapEtaRequest,
    current_user: CurrentUser = Depends(get_current_user),
):
    data = await calculate_eta(payload.origin, payload.destination, payload.mode)
    return MapEtaResponse(**data)


@router.get("/geocode")
async def geocode(
    place: str = Query(..., min_length=2),
    city: str | None = Query(None),
    current_user: CurrentUser = Depends(get_current_user),
):
    return await geocode_place(place, city)
