import logging


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=level.upper(),
        format="%(asctime)s %(levelname)-8s %(name)s: %(message)s",
    )
    # httpx loguea URLs completas en INFO; las bajamos a WARNING para no filtrar parámetros.
    logging.getLogger("httpx").setLevel(logging.WARNING)
