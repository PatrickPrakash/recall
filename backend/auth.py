import os
from fastapi import Header, HTTPException, status


def require_auth(authorization: str = Header(...)):
    token = authorization.removeprefix("Bearer ").strip()
    expected = os.getenv("AUTH_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=500, detail="AUTH_TOKEN not configured on server.")
    if token != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid auth token.",
        )
    return token
