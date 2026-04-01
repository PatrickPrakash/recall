import os
import json
import httpx


def _build_prompt(content: str, title: str, url: str) -> str:
    word_count = len(content.split())
    num_questions = max(3, min(10, word_count // 150))

    return f"""You are an expert quiz generator for every web article. Based on the article below, generate exactly {num_questions} multiple-choice questions that test the user's understanding of the article — not trivia, but real understanding of key ideas, arguments, or facts.

Article title: {title}
Source: {url}

--- ARTICLE START ---
{content}
--- ARTICLE END ---

Return ONLY a valid JSON array with this exact structure (no markdown, no explanation):
[
  {{
    "question": "...",
    "options": ["A text", "B text", "C text", "D text"],
    "answer_index": 0,
    "explanation": "Brief reason why this is correct.",
    "reference": "Short verbatim quote from the article this question is based on (max 100 chars)"
  }}
]

Rules:
- answer_index is 0-based (0=A, 1=B, 2=C, 3=D)
- All 4 options must be plausible
- Questions must be based only on the article content
- Explanations should be 1-2 sentences
- reference must be an exact short quote from the article text (copy-paste verbatim, not paraphrased)
"""


async def generate_quiz(content: str, title: str, url: str) -> list[dict]:
    api_key = os.getenv("CF_API_TOKEN", "")
    account_id = os.getenv("CF_ACCOUNT_ID", "")
    model = os.getenv("CF_MODEL", "@cf/meta/llama-3.2-3b-instruct")

    if not api_key:
        raise ValueError("CF_API_TOKEN not set.")
    if not account_id:
        raise ValueError("CF_ACCOUNT_ID not set.")

    api_url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions"

    prompt = _build_prompt(content, title, url)

    async with httpx.AsyncClient(timeout=60) as client:
        res = await client.post(
            api_url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": [{"role": "user", "content": prompt}],
                "max_tokens": 16384,
            },
        )

    if not res.is_success:
        raise ValueError(f"{res.status_code}: {res.text}")
    message = res.json()["choices"][0]["message"]
    raw = (message.get("content") or message.get("reasoning_content") or "").strip()

    # Strip markdown code fences if present
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]

    questions = json.loads(raw)

    # Validate structure
    for q in questions:
        assert "question" in q
        assert "options" in q and len(q["options"]) == 4
        assert "answer_index" in q and 0 <= q["answer_index"] <= 3

    return questions
