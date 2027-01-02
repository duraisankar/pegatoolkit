import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'jwt',
  path: 'jwt-decoder',
  name: 'JWT decoder',
  word: 'M12.5 11.5v5.5a1.5 1.5 0 0 1-3 0M14.5 11.5l1.5 7l1.5-5.5l1.5 5.5l1.5-7M22.5 11.5h4M24.5 11.5v7', // JWT
  icon: [
    ['faint', 'M7 24h12'],
    ['line', 'M28.5 27v-2.5a2.75 2.75 0 0 1 5.4-.75'],
    ['shape', 'M25.5 27h12v7h-12z'],
    ['line', 'M31.5 29.75v1.5'],
  ],
  zone: 'bg-drop-pink',
  tint: 'bg-tool-pink/10 text-tool-pink',
  card: {
    opens: 'Shows what is in a token, when it expires, and whether its signature is right.',
    // The three parts of a token, and an open lock.
    picture: [
      ['bar', 'M22 66h18'],
      ['faint', 'M52 66h24M22 79h50'],
      ['bar', 'M22 92h34'],
      ['line', 'M95 72v-10a11 11 0 0 1 21.5-3'],
      ['shape', 'M84 72h44v34h-44z'],
      ['line', 'M106 85v8'],
    ],
  },
  stored: [['jwt-decoder', 'settings']],
  page: {
    title: 'JWT decoder: read and check JSON Web Tokens in your browser',
    description: 'Free online JWT decoder. Paste a token to see its header and claims, when it expires, and whether its signature fits your key. Nothing is uploaded.',
    share: {
      title: 'Decode a JWT in your browser',
      text: 'See the claims of a token, when it expires, and whether its signature is right. Free, and nothing is uploaded.',
      image: '/og-jwt.png',
      imageAlt: 'The claims of a sample token in the JWT decoder',
    },
    app: {
      name: 'JWT decoder',
      description: 'Decodes JSON Web Tokens and checks their signatures in the browser, without uploading them.',
      features: [
        'Paste a token, a header, the response of a token endpoint or a log line',
        'Claims explained, with values exactly as they are written',
        'Times as dates, and whether the token has expired',
        'Signature check with a secret, public key, certificate, JWK or JWK set',
        'What is wrong with a token that is damaged or cut off',
      ],
    },
  },
}
