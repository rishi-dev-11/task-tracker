from typing import Any

from sqlalchemy.types import UserDefinedType


class CITEXT(UserDefinedType[str]):
    """PostgreSQL case-insensitive text type."""

    cache_ok = True

    def get_col_spec(self, **kw: Any) -> str:
        return "CITEXT"
