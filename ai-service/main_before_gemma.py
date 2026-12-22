
import os
import base64
import io
from typing import List

import httpx
import fitz  # PyMuPDF
from PIL import Image, ImageOps
from fastapi import FastAPI, UploadFile, File, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="MediLoop AI OCR Service")

# Keep your existing frontend integration working.
# Restrict CORS to your actual frontend origin before deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-OCR-Key"],
)

MODEL = "google/gemma-4-31b-it:free"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
MAX_PDF_PAGES = 3


def check_local_api_key(provided_key: str | None) -> None:
    """Protect the local OCR endpoint if OCR_API_KEY is configured."""
    expected_key = os.getenv("OCR_API_KEY")

    if expected_key and provided_key != expected_key:
        raise HTTPException(status_code=401, detail="Unauthorized")


def image_to_data_url(image: Image.Image) -> str:
    """Prepare an image for OpenRouter's image input format."""
    image = ImageOps.exif_transpose(image).convert("RGB")

    # Resize very large images without stretching handwriting.
    image.thumbnail((2000, 2000))

    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=92)

    encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
    return f"data:image/jpeg;base64,{encoded}"


def extract_image_data(file_bytes: bytes, filename: str) -> List[str]:
    """Convert an image or the first few PDF pages into image data URLs."""
    extension = os.path.splitext(filename or "")[1].lower()

    try:
        if extension == ".pdf":
            document = fitz.open(stream=file_bytes, filetype="pdf")

            if document.page_count == 0:
                raise HTTPException(status_code=400, detail="PDF has no pages")

            image_urls = []
            for page_number in range(min(document.page_count, MAX_PDF_PAGES)):
                page = document.load_page(page_number)
                pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
                image = Image.open(io.BytesIO(pixmap.tobytes("png")))
                image_urls.append(image_to_data_url(image))

            document.close()
            return image_urls

        image = Image.open(io.BytesIO(file_bytes))
        image.load()
        return [image_to_data_url(image)]

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Could not read this file. Upload a clear JPG, PNG, WEBP, or PDF.",
        )


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "model": MODEL,
        "provider": "OpenRouter",
        "device": "cloud",
    }


@app.post("/ocr")
async def recognize_prescription(
    file: UploadFile = File(...),
    x_ocr_key: str | None = Header(default=None, alias="X-OCR-Key"),
):
    check_local_api_key(x_ocr_key)

    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="OPENROUTER_API_KEY is not configured in the service environment",
        )

    filename = file.filename or "upload"
    allowed_extensions = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}

    if os.path.splitext(filename)[1].lower() not in allowed_extensions:
        raise HTTPException(
            status_code=415,
            detail="Supported files: JPG, JPEG, PNG, WEBP, and PDF",
        )

    file_bytes = await file.read()

    if not file_bytes:
        raise HTTPException(status_code=400, detail="The uploaded file is empty")

    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="File exceeds the 10 MB upload limit",
        )

    image_urls = extract_image_data(file_bytes, filename)

    prompt = """
Transcribe the visible handwriting exactly as written.

This is a transcription task, not a medical diagnosis.
- Preserve medicine names, strengths, numbers, units, and instructions as written.
- Do not guess unclear medicine names, doses, or frequencies.
- Mark unreadable text as [UNCLEAR].
- Preserve line breaks between prescription entries when possible.
- Do not add recommendations, corrections, or inferred instructions.
- Return only the transcription, with no introduction or explanation.
"""

    content = [{"type": "text", "text": prompt}]

    for image_url in image_urls:
        content.append({
            "type": "image_url",
            "image_url": {"url": image_url},
        })

    payload = {
        "model": MODEL,
        "messages": [
            {
                "role": "user",
                "content": content,
            }
        ],
        "temperature": 0,
        "max_tokens": 1200,
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            response = await client.post(
                OPENROUTER_URL,
                headers=headers,
                json=payload,
            )

        if response.status_code >= 400:
            # Avoid returning your API key or request headers to the client.
            try:
                error_data = response.json()
                message = error_data.get("error", {}).get(
                    "message", "OpenRouter request failed"
                )
            except Exception:
                message = "OpenRouter request failed"

            raise HTTPException(
                status_code=502,
                detail=f"OpenRouter returned HTTP {response.status_code}: {message}",
            )

        result = response.json()
        text = result["choices"][0]["message"]["content"]

        if not isinstance(text, str) or not text.strip():
            raise HTTPException(
                status_code=502,
                detail="The model returned an empty transcription",
            )

        return {
            "model": MODEL,
            "provider": "OpenRouter",
            "text": text.strip(),
            "verified": False,
            "requiresReview": True,
        }

    except HTTPException:
        raise
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=504,
            detail="OpenRouter timed out. Please retry with a clear, smaller image.",
        )
    except httpx.RequestError:
        raise HTTPException(
            status_code=502,
            detail="Could not connect to OpenRouter. Check your internet connection.",
        )
    except (KeyError, IndexError, TypeError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="OpenRouter returned an unexpected response",
        )
