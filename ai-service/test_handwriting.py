
from transformers import TrOCRProcessor, VisionEncoderDecoderModel
from PIL import Image
import torch

MODEL_NAME = "microsoft/trocr-base-handwritten"

print("Loading handwriting recognition model...")

processor = TrOCRProcessor.from_pretrained(MODEL_NAME)
model = VisionEncoderDecoderModel.from_pretrained(MODEL_NAME)

image_path = input("Enter the image path: ").strip().strip('"')

image = Image.open(image_path).convert("RGB")

pixel_values = processor(
    images=image,
    return_tensors="pt"
).pixel_values

with torch.no_grad():
    generated_ids = model.generate(pixel_values, max_new_tokens=128)

recognized_text = processor.batch_decode(
    generated_ids,
    skip_special_tokens=True
)[0]

print("\nRecognized handwriting:")
print(recognized_text)
