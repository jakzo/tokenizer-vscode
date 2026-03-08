// Try out the tokenizer extension here
// Make sure you launched the extension in the Extension Development Host!

const prompt = (strings: TemplateStringsArray, ...values: any[]) =>
  strings.reduce((acc, part, i) => acc + values[i - 1] + part);

const subject = "cats";

const myPrompt = prompt`Tell me a joke about ${subject} and make it funny!`;

console.log(myPrompt);

// Change the 'promptTokenizer.tokenSet' setting to see counts change!
