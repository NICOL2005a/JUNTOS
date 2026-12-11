from typing import Iterable

TASTE_KEYWORDS: dict[str, set[str]] = {
    "viajes": {"viaje", "escapada", "mirador", "pueblo", "naturaleza", "camping", "turismo", "playa", "bosque"},
    "música": {"música", "musica", "concierto", "karaoke", "jazz", "rock", "dj", "vinilo", "bar", "en vivo"},
    "comida": {"comida", "restaurante", "tacos", "café", "cafe", "brunch", "cena", "postre", "gastronomía", "ramen", "pizza"},
    "deportes": {"deporte", "deportes", "bici", "senderismo", "kayak", "boliche", "patinaje", "escalada", "parque", "correr"},
    "arte": {"arte", "museo", "galería", "exposición", "taller", "cerámica", "pintura", "cultura", "teatro"},
    "cine": {"cine", "película", "autocine", "cinépolis", "cineteca", "proyección", "palomitas"},
    "cultura": {"cultura", "museo", "historia", "teatro", "centro", "libro", "café literario", "arte"},
    "naturaleza": {"naturaleza", "parque", "bosque", "jardín", "picnic", "lago", "senderismo", "aire libre"},
}


def compute_match_percentage(
    tastes: Iterable[str],
    category: str | None = None,
    what_is_there: str | None = None,
    summary: str | None = None,
    title: str | None = None,
) -> int:
    clean_tastes = [t.strip().lower() for t in tastes if t and t.strip()]
    if not clean_tastes:
        return 76

    haystack = " ".join(
        part.lower() for part in [category or "", what_is_there or "", summary or "", title or ""] if part
    )
    if not haystack:
        return 70

    hits = 0
    partial_hits = 0
    for taste in clean_tastes:
        if taste in haystack:
            hits += 1
            continue
        synonyms = TASTE_KEYWORDS.get(taste, {taste})
        if any(word in haystack for word in synonyms):
            partial_hits += 1

    base = 64
    score = base + (hits * 18) + (partial_hits * 11)
    if category and category.lower() in clean_tastes:
        score += 8
    return max(52, min(99, score))
