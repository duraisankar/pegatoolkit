<!-- The field of a value. A secret is hidden until the user goes to it, and one that was not kept asks to be entered again. -->
<script lang="ts">
  interface Props {
    label: string
    value: string
    secret: boolean
    /** Whether it had a secret that was not stored. */
    removed?: boolean
    disabled?: boolean
    class?: string
    oninput: (value: string) => void
  }
  let { label, value, secret, removed = false, disabled = false, class: cls = '', oninput }: Props = $props()
</script>

<textarea
  class="field-text w-full min-w-0 font-mono text-xs wrap-anywhere {secret ? 'masked' : ''} {removed ? 'border-warn' : ''} {cls}"
  rows="1"
  spellcheck="false"
  autocomplete="off"
  aria-label={label}
  placeholder={removed ? 'Not kept. Enter it again.' : ''}
  {disabled}
  {value}
  oninput={(e) => oninput(e.currentTarget.value)}
></textarea>
