<script lang="ts">
  import type { MediaDetails } from '../../api/queries/media';
  import Icon from '../../components/Icon.svelte';
  import { pluralize } from '../../lib/format';
  import { toasts } from '../../state/toasts.svelte';
  import { copyMagnets, downloadReleases } from './releaseDownload';
  import type { PlacedRelease } from './releaseTopic';

  interface Props {
    media: MediaDetails;
    releases: PlacedRelease[];
  }

  let { media, releases }: Props = $props();

  const isAlone = $derived(releases.length === 1);
  const linkCount = $derived(pluralize(releases.length, 'lien'));
  let isSending = $state(false);

  async function send() {
    isSending = true;
    try {
      const folderName = await downloadReleases(media, releases);
      const destination = folderName ? `, dans le dossier « ${folderName} »` : '';
      toasts.success(`${linkCount} confié${isAlone ? '' : 's'} à ton logiciel torrent${destination}.`);
    } catch (error) {
      toasts.error(error);
    } finally {
      isSending = false;
    }
  }

  async function copy() {
    try {
      await copyMagnets(releases);
      toasts.success(`${linkCount} copié${isAlone ? '' : 's'} : colle-${isAlone ? 'le' : 'les'} dans ton logiciel torrent.`);
    } catch (error) {
      toasts.error(error, 'Impossible de copier');
    }
  }
</script>

<button class="btn btn-ghost btn-icon" type="button" disabled={isSending} title="Envoyer à ton logiciel torrent ({linkCount})" onclick={send}>
  <Icon name="download" size={16} />
</button>
<button class="btn btn-ghost btn-icon" type="button" title="Copier {isAlone ? 'le lien magnet' : `les ${releases.length} liens magnet`}" onclick={copy}>
  <Icon name="copy" size={14} />
</button>
