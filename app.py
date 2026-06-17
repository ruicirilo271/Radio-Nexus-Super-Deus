# -*- coding: utf-8 -*-
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Dict, List

import pytz
from flask import Flask, jsonify, render_template

app = Flask(__name__, template_folder="templates", static_folder="static")

APP_NAME = "Rádio Nexus"
APP_VERSION = "Super Deus Player + Spectrum 2026.06"
TIMEZONE = "Europe/Lisbon"

PROGRAMAS: List[Dict[str, Any]] = [
    {
        "nome": "Madrugada Nexus",
        "inicio": 0,
        "fim": 6,
        "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/OBSERVADORAAC.aac?dist=onlineradiobox",
        "descricao": "As notícias e análises da madrugada, com a equipa Nexus.",
        "categoria": "Atualidade",
        "tom": "Madrugada informativa",
    },
    {
        "nome": "Manhã Informativa",
        "inicio": 6,
        "fim": 10,
        "url": "https://directo.tsf.pt/tsfdirecto.mp3",
        "descricao": "Atualidade, trânsito e entrevistas em direto.",
        "categoria": "Informação",
        "tom": "Primeira linha do dia",
    },
    {
        "nome": "Foco Atual - CM Rádio",
        "inicio": 10,
        "fim": 13,
        "url": "https://emdireto.cmradio.pt/audio2/output-stream_1.m3u8",
        "descricao": "Informação e opinião com a equipa do Correio da Manhã Rádio.",
        "categoria": "Opinião",
        "tom": "Comentário e análise",
    },
    {
        "nome": "Desporto Total",
        "inicio": 13,
        "fim": 15,
        "url": "https://directo.tsf.pt/tsfdirecto.mp3",
        "descricao": "Futebol, resumos e entrevistas desportivas.",
        "categoria": "Desporto",
        "tom": "Ritmo de bancada",
    },
    {
        "nome": "Fórum de Opinião",
        "inicio": 15,
        "fim": 18,
        "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/OBSERVADORAAC.aac?dist=onlineradiobox",
        "descricao": "Debate político e económico com convidados e especialistas.",
        "categoria": "Debate",
        "tom": "Mesa aberta",
    },
    {
        "nome": "Jornal das 18",
        "inicio": 18,
        "fim": 20,
        "url": "https://directo.tsf.pt/tsfdirecto.mp3",
        "descricao": "Noticiário de fim de tarde e trânsito em direto.",
        "categoria": "Notícias",
        "tom": "Edição principal",
    },
    {
        "nome": "Noite CM Rádio",
        "inicio": 20,
        "fim": 22,
        "url": "https://emdireto.cmradio.pt/audio2/output-stream_1.m3u8",
        "descricao": "Entrevistas e comentário político e social com a CM Rádio.",
        "categoria": "Entrevistas",
        "tom": "Grande conversa",
    },
    {
        "nome": "Linha Desportiva",
        "inicio": 22,
        "fim": 0,
        "url": "https://playerservices.streamtheworld.com/api/livestream-redirect/OBSERVADORAAC.aac?dist=onlineradiobox",
        "descricao": "Análises e debates desportivos para fechar o dia.",
        "categoria": "Desporto",
        "tom": "Fecho competitivo",
    },
]

DEFAULT_STREAM: Dict[str, Any] = {
    "nome": APP_NAME,
    "inicio": 0,
    "fim": 0,
    "url": "https://directo.tsf.pt/tsfdirecto.mp3",
    "descricao": "Emissão contínua de informação, entrevistas e desporto.",
    "categoria": "Direto",
    "tom": "Emissão contínua",
}


def agora_lisboa() -> datetime:
    return datetime.now(pytz.timezone(TIMEZONE))


def hora_formatada(hora: int) -> str:
    return f"{hora:02d}:00"


def programa_ativo(programa: Dict[str, Any], hora: int) -> bool:
    inicio = int(programa["inicio"])
    fim = int(programa["fim"])

    if inicio == fim:
        return True
    if inicio < fim:
        return inicio <= hora < fim
    return hora >= inicio or hora < fim


def stream_tipo(url: str) -> str:
    clean = url.lower().split("?", 1)[0]
    if clean.endswith(".m3u8"):
        return "HLS / M3U8"
    if clean.endswith(".aac"):
        return "AAC"
    if clean.endswith(".mp3"):
        return "MP3"
    return "Stream direto"


def preparar_programa(programa: Dict[str, Any], ativo: bool = False) -> Dict[str, Any]:
    item = dict(programa)
    item["ativo"] = ativo
    item["inicio_txt"] = hora_formatada(int(item.get("inicio", 0)))
    item["fim_txt"] = hora_formatada(int(item.get("fim", 0)))
    item["tipo_stream"] = stream_tipo(str(item.get("url", "")))
    return item


def proximo_programa(hora: int) -> Dict[str, Any]:
    proximos = sorted(PROGRAMAS, key=lambda x: int(x["inicio"]))
    return next((p for p in proximos if int(p["inicio"]) > hora), proximos[0])


def fim_do_programa_dt(agora: datetime, programa: Dict[str, Any]) -> datetime:
    inicio = int(programa.get("inicio", 0))
    fim = int(programa.get("fim", 0))
    base = agora.replace(minute=0, second=0, microsecond=0)

    if inicio == fim:
        return base + timedelta(hours=24)

    if inicio < fim:
        fim_dt = base.replace(hour=fim)
        if fim_dt <= agora:
            fim_dt += timedelta(days=1)
        return fim_dt

    # Programa que atravessa a meia-noite, ex: 22 -> 0
    if agora.hour >= inicio:
        return (base + timedelta(days=1)).replace(hour=fim)
    return base.replace(hour=fim)


def programa_atual() -> Dict[str, Any]:
    agora = agora_lisboa()
    hora = agora.hour

    atual_base = next((p for p in PROGRAMAS if programa_ativo(p, hora)), DEFAULT_STREAM)
    proximo_base = proximo_programa(hora)
    fim_dt = fim_do_programa_dt(agora, atual_base)
    minutos_restantes = max(0, int((fim_dt - agora).total_seconds() // 60))

    atual = preparar_programa(atual_base, True)
    atual["termina_em"] = fim_dt.isoformat()
    atual["minutos_restantes"] = minutos_restantes

    return {
        "ok": True,
        "app": APP_NAME,
        "version": APP_VERSION,
        "timezone": TIMEZONE,
        "server_time": agora.isoformat(),
        "hora": hora,
        "programas_total": len(PROGRAMAS),
        "atual": atual,
        "proximo": preparar_programa(proximo_base, False),
    }


@app.after_request
def add_headers(response):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    response.headers["X-App-Name"] = APP_NAME
    return response


@app.route("/")
def index():
    return render_template("index.html", app_name=APP_NAME, app_version=APP_VERSION)


@app.route("/programa_atual")
@app.route("/api/programa_atual")
def get_programa():
    return jsonify(programa_atual())


@app.route("/api/grelha")
def api_grelha():
    agora = agora_lisboa()
    hora = agora.hour
    return jsonify(
        {
            "ok": True,
            "app": APP_NAME,
            "version": APP_VERSION,
            "timezone": TIMEZONE,
            "server_time": agora.isoformat(),
            "programas": [preparar_programa(p, programa_ativo(p, hora)) for p in PROGRAMAS],
        }
    )


@app.route("/grelha")
def grelha():
    agora = agora_lisboa()
    hora = agora.hour
    programas = [preparar_programa(p, programa_ativo(p, hora)) for p in PROGRAMAS]
    return render_template(
        "grelha.html",
        app_name=APP_NAME,
        app_version=APP_VERSION,
        programas=programas,
        hora_atual=hora,
        agora=agora,
    )


@app.route("/health")
@app.route("/api/health")
def health():
    data = programa_atual()
    return jsonify(
        {
            "ok": True,
            "app": APP_NAME,
            "version": APP_VERSION,
            "platform": "vercel-ready",
            "timezone": TIMEZONE,
            "server_time": data["server_time"],
            "programa_atual": data["atual"]["nome"],
            "stream": data["atual"]["url"],
            "stream_type": data["atual"]["tipo_stream"],
        }
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000, debug=True)
