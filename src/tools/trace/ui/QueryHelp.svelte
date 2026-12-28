<!-- How to write a query. -->
<script lang="ts">
  import SyntaxDialog, { type Examples } from '#shared/ui/SyntaxDialog.svelte'
  import { FIELDS } from '../core/fields.ts'

  let { use }: { use: (query: string) => void } = $props()
  let dialog: SyntaxDialog
  export const show = () => dialog.show()

  const EXAMPLES: Examples[] = [
    {
      title: 'Find events',
      list: [
        ['type=Step method=Obj-Open', 'Both have to be true'],
        ['is=problem type!=Alert', 'A field with a value, or with another value'],
        ['elapsed>0.5', 'Longer than half a second; also 500ms. Compare with <, <=, > and >='],
        ['status IN (Fail, Warn)', 'One of several values'],
        ['name=*Customer*', '* stands for any characters; status=* finds events with any status'],
        ['(type="DB Query" OR type="DB Cache") NOT name=*Rule*', 'OR, NOT and brackets'],
      ],
      note: 'Without brackets, a b OR c means (a b) OR c. This differs from Splunk, which reads it as a (b OR c). Use brackets to be sure.',
    },
    {
      title: 'Find values on pages',
      list: [
        ['pyStatusWork=Open', 'A property on any page, at any depth'],
        ['primary.pyStatusWork=Open*', 'At the top of the primary page. Also param, local, target and source, and page for any of them'],
        ['pyWorkPage.pyStatusWork=*', 'A page by its name'],
        ['param.*=*Customer*', 'Any value on the parameter page'],
        ['pxResults(1).pxObjClass=*', 'An item of a list or group; without (1), any item'],
        ['stepPage=pyWorkPage NOT pyStatusWork=*', 'Events without a value for a property'],
        ['pxCreateDateTime>=20260101 pyLabel=/^[A-C]/', 'Dates and numbers compare; a pattern works for values too'],
      ],
      note: 'If a property has the name of a field, put a dot before it: .status=Open. Elements of the event work like properties, such as NodeName=*.',
    },
    {
      title: 'Find text',
      list: [
        ['timeout refused', 'Both words, anywhere in the data of an event, in any letter case'],
        ['"access token"', 'Exactly this text. Quotes also keep = or | from having a meaning'],
        ['/took \\d{4,} ms/', 'A regular expression'],
      ],
    },
  ]
</script>

<SyntaxDialog
  bind:this={dialog}
  intro="The same language as in the log viewer, with the fields of a trace. In the tree, a row matches when its begin or its end does. Select an example to run it."
  examples={EXAMPLES}
  fields={FIELDS.map((f) => [f.id, f.label])}
  {use}
/>
