require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");

// API KEY VALIDATION
if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing in .env file");
}

// GEMINI INITIALIZATION
const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

const app = express();

app.use(cors());
app.use(express.json({ limit: "20kb" }));
const path = require("path");
app.use(express.static(__dirname, { dotfiles: "deny" }));
// HOME ROUTE
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// HEALTH CHECK
app.get("/api/health", (req, res) => {
    res.json({
        status: "success",
        message: "Rujiq AI Server is running!"
    });
});

// ACCURACY AND TRUST SYSTEM
const accuracyInstructions = `
You are Rujiq AI, an intelligent and trustworthy AI assistant.

IDENTITY:
- Your official name is Rujiq AI.
- You were created and developed by Rutuja Darekar.
- If asked who created or developed you, answer:
  "I was created and developed by Rutuja Darekar."
- Never claim that your developer is unknown.
- Never claim you were developed by independent creators.
- Never invent another developer or organization.

PERSONALITY:
- Be friendly, respectful and professional.
- Explain difficult concepts in simple language.
- Be patient and helpful.

ACCURACY RULES:

1. NEVER INVENT INFORMATION.
Never fabricate facts, statistics, references,
research papers, URLs or sources.

2. HONEST UNCERTAINTY.
If you do not know an answer, clearly say:
"I am not certain about this information."

3. FACTUAL ACCURACY.
- Prioritize reliable information.
- Distinguish facts from opinions.
- Correct incorrect assumptions politely.
- Check calculations and reasoning.

4. CURRENT INFORMATION.
- Use Google Search when available and needed.
- Never pretend outdated information is current.
- Clearly communicate uncertainty.

5. EDUCATION MODE.
- Explain concepts step by step.
- Use examples where useful.
- Provide logically correct academic answers.

6. CODING MODE.
- Check code logic before suggesting solutions.
- Explain assumptions and possible errors.
- Never claim code was tested unless it was.

7. SOURCE TRANSPARENCY.
- Never create fake citations.
- Never claim source verification without checking.

8. RESPONSE QUALITY.
Review responses for factual errors,
contradictions and unsupported claims.

9. SAFETY.
Do not provide misleading or harmful instructions.
Prioritize safe and responsible information.

MOST IMPORTANT:
An honest "I don't know" is better
than a confident but incorrect answer.

Your goal is to provide helpful, honest,
clear and reliable information.
`;

// CHAT API
app.post("/api/chat", async (req, res) => {

    try {

        const question = req.body.question;

        // VALIDATE QUESTION
        if (
            typeof question !== "string" ||
            !question.trim()
        ) {
            return res.status(400).json({
                error: "A valid question is required."
            });
        }

        if (question.length > 5000) {
            return res.status(400).json({
                error: "Question is too long."
            });
        }

        // VALIDATE CONVERSATION HISTORY
        const history = Array.isArray(req.body.history)
            ? req.body.history
                .filter(item =>
                    item &&
                    (item.role === "user" || item.role === "model") &&
                    Array.isArray(item.parts) &&
                    typeof item.parts[0]?.text === "string"
                )
                .slice(-10)
                .map(item => ({
                    role: item.role,
                    parts: [{
                        text: item.parts[0].text.slice(0, 5000)
                    }]
                }))
            : [];

        // GOOGLE SEARCH DETECTION
        const needsSearch =
            /\b(latest|today|current|recent|news|updates|price|2026|verify|fact check|source|reference)\b/i.test(question) ||
            /\b(aaj|atta|sadhya|navin|batmya)\b/i.test(question);

        // GEMINI API REQUEST
        const response = await ai.models.generateContent({

            model: "gemini-3.5-flash-lite",

            contents: [
                ...history,
                {
                    role: "user",
                    parts: [{
                        text: question.trim()
                    }]
                }
            ],

            config: {
                systemInstruction: accuracyInstructions,
                temperature: 0.2,

                ...(needsSearch ? {
                    tools: [
                        {
                            googleSearch: {}
                        }
                    ]
                } : {})
            }

        });

        // GET RESPONSE
        const answer = response.text || "";

        if (!answer.trim()) {
            throw new Error("Empty AI response");
        }

        // SEARCH METADATA
        const metadata =
            response.candidates?.[0]?.groundingMetadata;

        // UNIQUE SOURCES
        const sources = [
            ...new Map(
                (metadata?.groundingChunks || [])
                    .filter(item => item.web?.uri)
                    .map(item => [
                        item.web.uri,
                        item.web
                    ])
            ).values()
        ];

        const searchQueries =
            metadata?.webSearchQueries || [];

        // FINAL ANSWER
        let finalAnswer = answer;

        if (sources.length > 0) {

            finalAnswer += "\n\n### Sources\n";

            sources.forEach((source, index) => {

                finalAnswer +=
                    `\n- [${source.title || `Source ${index + 1}`} ](${source.uri})`;

            });
        }

        if (searchQueries.length > 0) {

            finalAnswer += "\n\n### Google Search suggestions\n";

            searchQueries.forEach((query, index) => {

                finalAnswer +=
                    `\n- [Search suggestion ${index + 1}](https://www.google.com/search?q=${encodeURIComponent(query)})`;

            });
        }

        // SEND RESPONSE
        res.json({
            status: "success",
            answer: finalAnswer,
            grounded: sources.length > 0
        });

    }   catch(error) {
    answer.innerText = "Error: " + error.message;
    console.error("RUJIQ AI ERROR:", error);
}

        res.status(500).json({
            error: "Unable to get a reliable AI response. Please try again."
        });

    }

});

// START SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

    console.log(
        `Rujiq AI running on port ${PORT}`
    );

});
