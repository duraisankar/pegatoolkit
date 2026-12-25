<script lang="ts">
  import { type Suggestion, withValue } from '#shared/core/query.ts'
  import Icon from '#shared/ui/Icon.svelte'
  import QueryField from '#shared/ui/QueryField.svelte'
  import { FIELD } from '../core/fields.ts'
  import { COMMANDS } from '../core/pipe.ts'
  import { splitPipe, suggestFields, valueAt } from '../core/query.ts'
  import { short } from './format.ts'
  import QueryHelp from './QueryHelp.svelte'
  import { logs } from './state.svelte.ts'

  let field: QueryField
  let help: QueryHelp
  export const focus = () => field.focus()

  async function suggest(q: string, at: number): Promise<Suggestion[]> {
    let piped = false
    try {
      piped = splitPipe(q.slice(0, at))[1] !== null
    } catch {
      // In an open quote, which may still be a value.
    }
    if (piped) {
      const command = /\|\s*([a-z]*)$/i.exec(q.slice(0, at))
      if (!command) return suggestFields(q, at, true)
      const start = at - command[1].length
      return COMMANDS.filter(([name]) => name.startsWith(command[1].toLowerCase())).map(([name, example]) => ({ label: name, note: example, query: `${q.slice(0, start)}${name} ${q.slice(at)}`, at: start + name.length + 1 }))
    }
    const value = valueAt(q, at)
    if (!value) return suggestFields(q, at, false)
    const { values } = await logs.client!.ask('values', value.field, value.typed.replaceAll('*', ''), 12)
    return values.map((v) => ({ label: v.value, note: `${FIELD[value.field].label}, ${short(v.count)}`, ...withValue(q, value.from, at, v.value) }))
  }
</script>

<QueryHelp bind:this={help} use={(q) => field.run(q)} />

<form class="border-line flex items-start gap-2 border-b px-3 py-2" role="search" onsubmit={(e) => (e.preventDefault(), field.run())}>
  {#if logs.canGoBack}
    <button class="btn h-8" type="button" title="Back to the search before this one" onclick={() => logs.back()}><Icon name="back" />Back</button>
  {/if}
  <QueryField bind:this={field} query={logs.query} error={logs.queryError} label="Search the logs" placeholder="level=ERROR user=* &quot;access token&quot; | stats count by logger" {suggest} run={(q) => logs.setQuery(q)} />
  <button class="btn h-8" type="button" aria-haspopup="dialog" onclick={() => help.show()}>Syntax</button>
</form>
