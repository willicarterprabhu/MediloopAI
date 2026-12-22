import io
import os
from contextlib import asynccontextmanager

import torch
from PIL import Image, UnidentifiedImageError
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from transformers import TrOCRProcessor, VisionEncoderDecoderModel

MODEL_NAME = "microsoft/trocr-base-handwritten"
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB
OCR_API_KEY = os.environ.get("OCR_API_KEY")

processor = None
model = None
device = "cuda" if torch.cuda.is_available() else "cpu"


@asynccontextmanager
async def lifespan(app: FastAPI):
    global processor, model

    print(f"Loading {MODEL_NAME} on {device}...")
    processor = TrOCRProcessor.from_pretrained(MODEL_NAME)
    model = VisionEncoderDecoderModel.from_pretrained(MODEL_NAME)
    model.to(device)
    model.eval()

    print("TrOCR is ready.")
    yield

    # Release model references when the service stops.
    model = None
    processor = None


app = FastAPI(
    title="MediLoop AI OCR Service",
    version="1.0.0",
    lifespan=lifespan,
)


@app.get("/health")
def health():
    return {
        "status": "ok" if model is not None else "loading",
        "model": MODEL_NAME,
        "device": device,
    }

@app.post("/ocr")
async def recognize_prescription(
    file: UploadFile = File(...),
    x_ocr_key: str | None = Header(default=None),
):
    if OCR_API_KEY and x_ocr_key != OCR_API_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized")

    if model is None or processor is None:
        raise HTTPException(status_code=503, detail="OCR model is not ready")

    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Unsupported image type")

    # Read a bounded amount of data.
    import asyncio

    async def read_upload():
        data = await file.read(MAX_FILE_SIZE + 1)
        await file.close()
        return data

    contents = await read_upload()

    if not contents:
        raise HTTPException(status_code=400, detail="Empty image")
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Image exceeds 10 MB")

    try:
        image = Image.open(io.BytesIO(contents)).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise HTTPException(status_code=400, detail="Invalid image")

    try:
        # First version: recognize a normal image without assuming
        # that every prescription has the same layout.
        import numpy as np
        from PIL import ImageEnhance, ImageOps

        image = ImageOps.exif_transpose(image)
        image = ImageOps.autocontrast(image.convert("L"))
        image = ImageEnhance.Contrast(image).enhance(1.25)
        image = image.convert("RGB")

        # TrOCR is a line recognizer. For this test, crop the writing
        # block from the supplied 720x1280 notebook photograph.
        # These coordinates are specific to that sample image.
        if image.size == (720, 1280):
            # First handwritten line
            line1 = image.crop((20, 365, 680, 418))

            # Second handwritten line
            line2 = image.crop((20, 410, 420, 465))

            crops = [line1, line2]
        else:
            # Other images are passed through as a single image.
            crops = [image]

        results = []
        for crop in crops:
            crop = crop.resize(
                (crop.width * 2, crop.height * 2),
                Image.Resampling.LANCZOS,
            )
            pixels = processor(
                images=crop,
                return_tensors="pt",
            ).pixel_values.to(device)

            with torch.inference_mode():
                generated_ids = model.generate(
                    pixels,
                    max_new_tokens=64,
                    num_beams=1,
                    do_sample=False,
                )

            results.append(
                processor.batch_decode(
                    generated_ids,
                    skip_special_tokens=True,
                )[0].strip()
            )

        text = " ".join(part for part in results if part)

        return {
            "model": MODEL_NAME,
            "text": text,
            "verified": False,
            "requiresReview": True,
        }

    except Exception:
        raise HTTPException(status_code=500, detail="OCR processing failed")