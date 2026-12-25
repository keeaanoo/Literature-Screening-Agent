from functools import lru_cache
from io import BytesIO
from inspect import signature

import torch
from deep_translator import MyMemoryTranslator
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pypdf import PdfReader
from sentence_transformers import CrossEncoder


MODEL_NAME = "cross-encoder/ms-marco-MiniLM-L-6-v2"
activation_parameter = (
    "default_activation_function"
    if "default_activation_function" in signature(CrossEncoder).parameters
    else "activation_fn"
)
model = CrossEncoder(
    MODEL_NAME,
    **{activation_parameter: torch.nn.Sigmoid()},
)

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class CheckRequest(BaseModel):
    research_topic: str
    paper_title: str
    paper_abstract: str


@lru_cache(maxsize=256)
def translate_to_english(text: str) -> str:
    """Translate Indonesian text to English using MyMemoryTranslator, with caching."""
    try:
        translated = MyMemoryTranslator(source="id-ID", target="en-GB").translate(text)
        return translated or text
    except Exception:
        return text


def check_relevance(research_topic: str, paper_text: str) -> dict[str, str | float]:
    translated_topic = translate_to_english(research_topic)
    score = float(model.predict([(translated_topic, paper_text)])[0])
    return {
        "verdict": "RELEVANT" if score >= 0.5 else "NOT RELEVANT",
        "confidence": round(score * 100, 2),
        "raw_score": round(score, 4),
    }


@app.post("/api/check")
def check_paper(request: CheckRequest) -> dict[str, str | float]:
    paper_text = f"{request.paper_title}\n\n{request.paper_abstract}"
    return check_relevance(request.research_topic, paper_text)


@app.post("/api/check-pdf")
def check_pdf(
    research_topic: str = Form(...),
    file: UploadFile = File(...),
) -> dict[str, str | float]:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Uploaded file must be a PDF.")

    try:
        reader = PdfReader(BytesIO(file.file.read()))
        if not reader.pages:
            raise HTTPException(status_code=400, detail="The PDF contains no pages.")
        paper_text = (reader.pages[0].extract_text() or "")[:2000].strip()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail="Unable to extract text from the uploaded PDF.",
        ) from exc

    if not paper_text:
        raise HTTPException(
            status_code=400,
            detail="No extractable text was found on the first PDF page.",
        )

    return check_relevance(research_topic, paper_text)
