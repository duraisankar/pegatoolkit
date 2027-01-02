<!-- The two things people ask first: is it still valid, and is the signature right. -->
<script lang="ts">
  import Icon, { type IconName } from '#shared/ui/Icon.svelte'
  import { dateOf, span } from '../core/claims.ts'
  import { isNone } from '../core/token.ts'
  import { app } from './state.svelte.ts'

  interface Said {
    icon: IconName
    tone: string
    text: string
    more: string
  }
  const [GOOD, BAD, WARN, PLAIN] = ['text-diff', 'text-bad', 'text-warn', 'text-soft']
  const time: Said = $derived.by(() => {
    const v = app.validity
    if (!app.token!.payload) return { icon: 'lock', tone: PLAIN, text: 'Encrypted', more: 'Only its header can be read.' }
    if (!v) return { icon: 'time', tone: WARN, text: 'Expiry unknown', more: 'The payload can not be read as claims.' }
    if (v.is === 'endless') return { icon: 'time', tone: WARN, text: 'Never expires', more: 'It has no exp.' }
    if (v.is === 'unclear') return { icon: 'time', tone: WARN, text: 'Expiry unclear', more: `Programs can read its ${v.names.join(' and ')} in different ways.` }
    if (v.is === 'expired') return { icon: 'time', tone: BAD, text: `Expired ${span(app.now - v.ms)} ago`, more: dateOf(v.ms) }
    if (v.is === 'early') return { icon: 'time', tone: BAD, text: `Not valid yet, for ${span(v.ms - app.now)}`, more: `From ${dateOf(v.ms)}` }
    return { icon: 'time', tone: GOOD, text: `Expires in ${span(v.ms - app.now)}`, more: dateOf(v.ms) }
  })
  const signature: Said = $derived.by(() => {
    const { check, needs, token } = app
    const alg = token!.alg ?? ''
    if (isNone(alg)) return { icon: 'problem', tone: BAD, text: 'Not signed', more: 'Anyone can make or change it.' }
    if (check?.is === 'right') return { icon: 'check', tone: GOOD, text: 'Signature fits', more: alg }
    if (check?.is === 'wrong') return { icon: 'problem', tone: BAD, text: 'Signature does not fit', more: alg }
    if (check || needs!.is === 'nothing') return { icon: 'lock', tone: PLAIN, text: "Signature can't be checked", more: alg }
    return { icon: 'lock', tone: PLAIN, text: 'Signature not checked', more: `${alg}, needs a ${needs!.is === 'secret' ? 'secret' : 'public key'}` }
  })
</script>

<dl class="grid gap-3 sm:grid-cols-2">
  {#each [['Validity', time], ['Signature', signature]] as const as [name, said] (name)}
    <div class="border-line rounded-md border px-3 py-2">
      <dt class="sr-only">{name}</dt>
      <dd>
        <p class="flex items-center gap-1.5 text-base font-semibold {said.tone}"><Icon name={said.icon} />{said.text}</p>
        <p class="text-soft">{said.more}</p>
      </dd>
    </div>
  {/each}
</dl>
