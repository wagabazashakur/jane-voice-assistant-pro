// API keys for the Nakato Jane voice assistant.
// If left blank, Jane can still answer built-in interview questions offline.
// For general knowledge (anything outside the built-in answers), she'll prompt you
// to paste an OpenAI API key when needed.
window.OPENAI_API_KEY = '';
window.AZURE_TTS_KEY = '';
window.AZURE_REGION = '';

// Enable on-demand prompting for missing keys when general knowledge is requested.
window.AUTO_PROMPT_FOR_KEYS = true;
