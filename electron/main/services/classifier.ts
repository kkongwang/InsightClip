import OpenAI from 'openai'

const model = 'gpt-4.1-mini'

function getClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return null
  }
  return new OpenAI({ apiKey })
}

export async function suggestCategories(input: {
  title: string
  text: string
}): Promise<Array<{ suggestedCategory: string; confidence: number; rationale: string }>> {
  const client = getClient()
  if (!client) {
    return [
      {
        suggestedCategory: 'Needs API Key',
        confidence: 0.2,
        rationale: 'OPENAI_API_KEY is missing. Set it in your .env file.'
      }
    ]
  }

  const prompt = `Classify the content into 1-3 practical categories.\nReturn strict JSON array items with fields suggestedCategory, confidence (0-1), rationale.\nTitle: ${input.title}\nText: ${input.text.slice(0, 3000)}`

  const response = await client.responses.create({
    model,
    input: prompt,
    text: {
      format: {
        type: 'json_schema',
        name: 'category_suggestions',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              suggestedCategory: { type: 'string' },
              confidence: { type: 'number' },
              rationale: { type: 'string' }
            },
            required: ['suggestedCategory', 'confidence', 'rationale']
          }
        },
        strict: true
      }
    }
  })

  const output = response.output_text
  const parsed = JSON.parse(output) as Array<{
    suggestedCategory: string
    confidence: number
    rationale: string
  }>

  return parsed.slice(0, 3)
}
