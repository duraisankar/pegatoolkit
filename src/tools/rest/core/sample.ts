/**
 * Requests to try the tool with. They are made here, not downloaded, and go to
 * a public test service that answers with what it was sent and lets any site
 * read that. Like any request, each is sent only when the user presses Send.
 */
import { type Collection, newCollection, type Node, type Request } from './postman.ts'
import { setRaw } from './url.ts'

const HOST = 'httpbin.org'
export const SAMPLE_NOTE = `The sample requests go to ${HOST}, a public test service that others run. Nothing is sent until you press Send. Do not put real data in them.`

const request = (name: string, method: string, path: string, description: string, more: Partial<Request> = {}): Node => ({
  name,
  request: { method, header: [], url: setRaw({}, `{{sampleUrl}}${path}`), description, ...more },
  response: [],
})
const auth = (type: string, values: Record<string, string>) => ({ type, [type]: Object.entries(values).map(([key, value]) => ({ key, value, type: 'string' })) })

export function sampleCollection(): Collection {
  const made = newCollection('Sample requests')
  const one = request('Path parameter', 'GET', '/anything/cases/:caseID?view=summary', 'The value of :caseID is under Parameters.')
  one.request!.url!.variable = [{ key: 'caseID', value: 'C-1001' }]
  return {
    ...made,
    info: { ...made.info, description: SAMPLE_NOTE },
    // Names that no environment of the user is likely to have, as one would go before these.
    variable: [{ key: 'sampleUrl', value: `https://${HOST}` }, { key: 'sampleUser', value: 'sample' }], // prettier-ignore
    item: [
      request('URL parameters', 'GET', '/get?status=open&limit=10', 'The response lists the parameters that arrived. {{sampleUrl}} is a variable of the collection.'),
      one,
      request('JSON body', 'POST', '/post', 'The response has the JSON that arrived. {{$isoTimestamp}} is the time of sending.', {
        header: [{ key: 'Accept', value: 'application/json' }],
        body: { mode: 'raw', raw: '{\n  "caseTypeID": "MyOrg-Work-Order",\n  "content": {\n    "Customer": "Ann",\n    "Amount": 125.50\n  },\n  "sentAt": "{{$isoTimestamp}}"\n}', options: { raw: { language: 'json' } } },
      }),
      request('Form', 'POST', '/post', 'The response lists the form fields that arrived.', { body: { mode: 'urlencoded', urlencoded: [{ key: 'name', value: 'Ann' }, { key: 'city', value: 'Oslo' }] } }), // prettier-ignore
      request('XML response', 'GET', '/xml', 'The response is shown as text.'),
      request('Status 404', 'GET', '/status/404', 'The server answers with the status in the URL, and with nothing else.'),
      {
        name: 'Auth',
        item: [
          // The values are names of variables, so they are not taken for secrets and still work after a reload.
          request('Basic', 'GET', '/basic-auth/{{sampleUser}}/{{sampleUser}}', 'The user name and password are under Auth. With others the server answers with status 401.', { auth: auth('basic', { username: '{{sampleUser}}', password: '{{sampleUser}}' }) }),
          request('Bearer token', 'GET', '/bearer', 'The server takes any token, and answers with it.', { auth: auth('bearer', { token: '{{$guid}}' }) }),
        ],
      },
    ],
  }
}
