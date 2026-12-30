<script lang="ts">
  interface FilterGroup {
    title: string;
    note: string;
    filters: [syntax: string, effect: string][];
  }

  const groups: FilterGroup[] = [
    {
      title: 'Choisir les mots',
      note: 'Un mot trouve aussi ceux qui commencent pareil : « multi » trouve « MultiSub ». Majuscules ou minuscules, c’est pareil.',
      filters: [
        ['frieren 1080p', 'Les deux mots doivent être dans le nom.'],
        ['vostfr|multi', 'L’un ou l’autre suffit.'],
        ['(vostfr|multi) 1080p', 'Les parenthèses regroupent : l’un des deux, et toujours 1080p.'],
        ['-x265', 'Écarte les sorties qui contiennent ce mot.'],
        ['"beyond journey"', 'Ces mots exactement, dans cet ordre. À garder hors des parenthèses, sinon les résultats sont imprévisibles.'],
      ],
    },
    {
      title: 'Choisir le rayon',
      note: 'À mettre à la fin de la ligne. Sans rien, Ruruka cherche dans tous les anime.',
      filters: [
        ['&c=1_0', 'Tous les anime.'],
        ['&c=1_2', 'Traduits en anglais, avec la plupart des multi-sous-titres.'],
        ['&c=1_3', 'Traduits dans une autre langue : c’est là que se rangent les VOSTFR.'],
        ['&c=1_4', 'Les versions brutes, sans traduction.'],
      ],
    },
    {
      title: 'Filtrer les fichiers',
      note: 'Aussi en fin de ligne, et ça se cumule : <AnyName> vostfr &c=1_3&f=1',
      filters: [
        ['&f=1', 'Sans les « remakes » (les reprises d’une sortie existante).'],
        ['&f=2', 'Seulement les membres de confiance, affichés sur fond vert.'],
        ['&u=pseudo', 'Seulement ce que ce membre a publié.'],
      ],
    },
    {
      title: 'Quand il y a trop de résultats',
      note: 'Le site s’arrête à 1 000 fichiers par recherche. Ruruka demande les plus partagés, puis trie lui-même par qualité ; tu peux demander d’autres fichiers.',
      filters: [
        ['&s=id&o=desc', 'Les plus récents : pratique pour une série de plusieurs centaines d’épisodes.'],
        ['&s=size&o=desc', 'Les plus gros : les saisons complètes d’abord.'],
      ],
    },
  ];
</script>

<details>
  <summary>Comment marchent les filtres ?</summary>
  {#each groups as group (group.title)}
    <h3>{group.title}</h3>
    <p>{group.note}</p>
    <dl>
      {#each group.filters as [syntax, effect] (syntax)}
        <dt><code>{syntax}</code></dt>
        <dd>{effect}</dd>
      {/each}
    </dl>
  {/each}
  <h3>Bon à savoir</h3>
  <p>
    Les caractères japonais sont ignorés : <code>&lt;JPName&gt;</code> ne trouve rien tout seul, et un titre comme « 第2期 » se réduit à « 2 ». Préfère
    <code>&lt;AnyName&gt;</code>.
  </p>
  <p>
    <code>&lt;AnyEpisode&gt;</code> s’écrit avec des guillemets : garde-le hors des parenthèses. Avec <code>&lt;Episode&gt;</code>, chercher le 10 trouve aussi tous
    les « 1080p ».
  </p>
</details>

<style>
  details {
    margin-top: var(--space5);
    padding: var(--space3) var(--space4);
    border: var(--outlineThin);
    border-radius: var(--radiusSmall);
    background: var(--colorSunken);
    font-size: var(--fontSizeSm);
  }

  summary {
    color: var(--textSoft);
    cursor: pointer;
    font-weight: 800;
  }

  h3 {
    margin-top: var(--space4);
    color: var(--textSoft);
  }

  p {
    color: var(--textFaint);
  }

  p + p {
    margin-top: var(--space2);
  }

  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--space2) var(--space4);
    margin: var(--space2) 0 0;
  }

  dd {
    margin: 0;
  }

  code {
    padding: 1px 8px;
    border-radius: 4px;
    background: var(--colorPaper);
    color: var(--textSoft);
    font-family: var(--fontFile);
  }
</style>
