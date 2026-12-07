"""用 uvicorn cloud_models:app 启动问答和文生图服务。"""
from fastapi import FastAPI

from image_generation import router as drawing
from text_chat import router as questions

app = FastAPI(title="森知 · 问答与文生图模型")
app.include_router(questions)
app.include_router(drawing)
