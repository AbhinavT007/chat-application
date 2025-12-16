import dotenv from "dotenv";

dotenv.config();

async function listModels() {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`;

    const response = await fetch(url);
    const data = await response.json();

    console.log("\n==== Available Gemini Models ====\n");

    if (!data.models) {
      console.log("No models found. API key may be invalid.");
      console.log(data);
      return;
    }

    data.models.forEach((model, index) => {
      console.log(`${index + 1}. ${model.name}`);
      console.log(`   Supported: ${model.supportedGenerationMethods}`);
      console.log("-------------------------------------------");
    });

  } catch (err) {
    console.error("Error listing models:", err);
  }
}

listModels();
