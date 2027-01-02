import type { Tool } from '#app/tool.ts'

export const tool: Tool = {
  id: 'rest',
  path: 'rest-client',
  name: 'REST client',
  word: 'M10.5 18.5l2.5-7l2.5 7M11.4 16.5h3.2M18.5 18.5v-7h2a2 2 0 0 1 0 4h-2M25.5 11.5v7', // API
  icon: [
    ['faint', 'M7 24h12'],
    ['shape', 'M24 21.5l14 6.25l-14 6.25l2.5-6.25z'],
  ],
  zone: 'bg-drop',
  tint: 'bg-accent/10 text-accent',
  card: {
    opens: 'Sends requests to your APIs, with the collections and environments you export from Postman.',
    // A request with its method, its answer, and a paper plane.
    picture: [
      ['bar', 'M22 66h14'],
      ['faint', 'M48 66h32M22 79h40M22 92h52'],
      ['shape', 'M88 66l52 22l-52 22l9-22z'],
      ['line', 'M97 88h20'],
    ],
  },
  stored: [['rest-client', 'settings']],
  storedApart: 'collections, environments and history',
  page: {
    title: 'REST client for Pega: use Postman collections in your browser',
    description: 'Free online REST client. Import Postman collections and environments, and call Pega and other APIs straight from your browser, without an account.',
    share: {
      title: 'Call REST APIs from your browser',
      text: 'Import Postman collections and send requests straight from your browser. Free, and without an account.',
      image: '/og-rest.png',
      imageAlt: 'A request and its response open in REST client for Pega',
    },
    app: {
      name: 'REST client for Pega',
      description: 'Sends requests to REST APIs straight from the browser, with collections and environments from Postman.',
      features: [
        'Import and export of Postman collections and environments',
        'Variables and environments',
        'Basic, bearer token, API key and OAuth 2.0 client credentials',
        'JSON, XML, form and file bodies',
        'Import and export of cURL commands',
        'History of sent requests',
      ],
    },
  },
}
