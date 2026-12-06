# VISUALIQ — Visual Intelligence Lab

A visual reasoning benchmark prototype built with React and Vite.

## Features
- Synthetic chart and visual reasoning challenge generation
- Deterministic ground-truth answer validation
- Model response evaluation and evaluation history
- AI vision analysis edge function

## Technology stack
React, Vite, JavaScript, CSS, Apper edge functions, and the OpenAI Responses API (GPT-4.1-mini).

## Run locally
```bash
npm install
npm run dev
```

## Hosted prototype
https://visualiqtools.apper.so

## Configuration
The AI vision edge function expects the `OPENAI_API_KEY` secret to be configured in the Apper environment. Do not commit secrets or a local `.env` file.

Some Apper platform-managed configuration and mock account data are intentionally not exported.
