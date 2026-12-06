apper.serve(async (req) => {
  const send = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" }
    });

  if (req.method !== "POST") {
    return send({ success: false, message: "Use POST for image analysis." }, 405);
  }

  let payload;
  try {
    payload = await req.json();
  } catch {
    return send({ success: false, message: "The request body must be valid JSON." }, 400);
  }

  const imageDataUrl = payload?.imageDataUrl;
  const question = String(payload?.question || "").trim();
  const challengeTitle = String(payload?.challengeTitle || "Visual reasoning task").slice(0, 120);

  if (typeof imageDataUrl !== "string" || !imageDataUrl.startsWith("data:image/png;base64,")) {
    return send({ success: false, message: "A PNG chart image is required." }, 400);
  }

  if (imageDataUrl.length > 10000000) {
    return send({ success: false, message: "The chart image is too large. Please generate it again." }, 413);
  }

  if (!question || question.length > 500) {
    return send({ success: false, message: "A valid visual question is required." }, 400);
  }

  try {
    const apiKey = await apper.getSecret("OPENAI_API_KEY");
    if (!apiKey) {
      return send({ success: false, message: "The OpenAI API key has not been configured in project secrets." }, 503);
    }

    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + apiKey
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        store: false,
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: "You are being evaluated on visual perception. Inspect the attached chart image itself. Do not assume values from prior context and do not guess. Task: " + challengeTitle + ". Question: " + question + ". Return a concise answer and a short explanation of the visual evidence. Return only valid JSON with exactly two string fields: answer and explanation."
              },
              {
                type: "input_image",
                image_url: imageDataUrl,
                detail: "high"
              }
            ]
          }
        ]
      })
    });

    const result = await upstream.json();

    if (!upstream.ok) {
      const message = upstream.status === 401
        ? "The configured OpenAI API key was rejected. Check the project secret."
        : upstream.status === 429
          ? "The vision API rate limit or available credits were reached. Try again later."
          : "The vision provider could not complete the analysis. Please try again.";
      return send({ success: false, message, providerStatus: upstream.status }, 502);
    }

    const outputText = (result.output || [])
      .flatMap((item) => item.content || [])
      .filter((item) => item.type === "output_text")
      .map((item) => item.text || "")
      .join("\n")
      .trim();

    if (!outputText) {
      return send({ success: false, message: "The vision model returned no readable answer." }, 502);
    }

    let parsed;
    try {
      parsed = JSON.parse(outputText);
    } catch {
      parsed = {
        answer: outputText.slice(0, 500),
        explanation: "The model returned a response that was not formatted as structured JSON."
      };
    }

    return send({
      success: true,
      provider: "OpenAI",
      model: "gpt-4.1-mini",
      answer: String(parsed.answer || "").slice(0, 500),
      explanation: String(parsed.explanation || "").slice(0, 1200)
    });
  } catch (error) {
    return send({
      success: false,
      message: "The image analysis service encountered an unexpected error."
    }, 500);
  }
});