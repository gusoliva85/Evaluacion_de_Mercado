import httpx


def new_http_client() -> httpx.Client:
    """Cliente HTTP compartido (pool de conexiones) para los conectores."""
    return httpx.Client(headers={"User-Agent": "evaluacion-mercado/0.1 (uso interno)"})
