import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'base64',
  path: 'base64-converter',
  name: 'Base64 converter',
  word: 'M9.5 11.5v7h2.25a1.9 1.9 0 0 0 0-3.8h-2.25M9.5 11.5h1.9a1.6 1.6 0 0 1 0 3.2M20 11.5c-2 .3-3.5 2.2-3.5 5a2 2 0 1 0 4 0a2 2 0 0 0-4 0M26.5 18.5v-7l-3.5 5h4.5', // B64
  icon: [
    ['faint', 'M7 24h12'],
    ['shape', 'M25 21.5h13v12.5h-13z'],
    ['line', 'M28 26h7M33.25 24l2 2-2 2M35 30.5h-7M29.75 28.5l-2 2 2 2'],
  ],
  zone: 'bg-drop-orange',
  tint: 'bg-tool-orange/10 text-tool-orange',
  card: {
    opens: 'Turns text and files into Base64, and Base64 back into what it was.',
    // Lines of Base64, which end with an equals sign, and a sheet with arrows both ways.
    picture: [
      ['bar', 'M22 66h30'],
      ['faint', 'M64 66h10M22 79h46'],
      ['bar', 'M22 92h18M52 88h12M52 97h12'],
      ['shape', 'M84 58h46v48h-46z'],
      ['line', 'M93 74h28M114 67l7 7-7 7M121 91h-28M100 84l-7 7 7 7'],
    ],
  },
  stored: [['base64-converter', 'settings']],
  page: {
    title: 'Base64 converter: encode and decode text and files in your browser',
    description: 'Free online Base64 encoder and decoder. Paste text or open any file, copy the Base64, or turn Base64 back into text or the original file. Nothing is uploaded.',
    share: {
      title: 'Encode and decode Base64 in your browser',
      text: 'Turn text and files into Base64 and back. Free, and nothing is uploaded.',
      image: '/og-base64.png',
      imageAlt: 'Text and its Base64 in the Base64 converter',
    },
    app: {
      name: 'Base64 converter',
      description: 'Encodes and decodes Base64 in the browser, without uploading anything.',
      features: [
        'Paste text, or open any file of up to 500 MB',
        'Standard Base64, Base64url, data URLs and lines of 64 or 76 characters',
        'Decoded files that are saved with the right ending, such as PDF, pictures and Word files',
        'Text in UTF-8, UTF-16 and Windows-1252, and hex for anything else',
        'The line and column of a character that does not belong in Base64',
      ],
    },
  },
}
