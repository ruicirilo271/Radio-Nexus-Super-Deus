# Rádio Nexus — Super Deus Vercel

Aplicação Flask preparada para publicar no Vercel com player premium, programação automática por horário de Lisboa e spectrum analyzer reforçado.

## Estrutura

```txt
radio_nexus_super_deus/
├── app.py
├── requirements.txt
├── vercel.json
├── README.md
├── templates/
│   ├── index.html
│   └── grelha.html
└── static/
    ├── script.js
    └── style.css
```

## Como correr no PC

```bash
pip install -r requirements.txt
python app.py
```

Abre no browser:

```txt
http://127.0.0.1:8000
```

## Como publicar no Vercel

1. Sobe estes ficheiros para o GitHub.
2. No Vercel, importa o repositório.
3. Não cries variável `TZ`, porque o Vercel não permite configurar essa variável.
4. Faz Deploy.

A app já usa `Europe/Lisbon` diretamente no backend.

## Rotas

```txt
/                  Página principal
/grelha            Grelha visual
/programa_atual    API do programa atual
/api/programa_atual API alternativa
/api/grelha        API com todos os programas
/health            Diagnóstico simples
/api/health        Diagnóstico simples
```

## Notas sobre o spectrum equalizer

O spectrum tem dois modos:

- `Áudio real / Web Audio`: quando o stream permite análise pelo browser.
- `Modo Visual Super Deus`: quando o stream bloqueia CORS/análise de áudio. Neste caso o spectrum continua animado para não ficar parado.

Isto é necessário porque vários streams públicos deixam tocar o áudio, mas não deixam o navegador analisar as frequências reais.
