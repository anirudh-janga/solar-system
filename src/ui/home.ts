// Home landing page for implemented solar system objects and their real-world reference images.
// Loaded lazily only on the root route so 3D world bundles and frame loops remain untouched.
import {
  REFERENCE_GALLERY,
  type ReferenceImageEntry,
  type ReferenceImageKind,
} from 'virtual:reference-gallery';
import { getBody, type BodyDescriptor, type BodyId } from '../core/api/catalogue';
import { siteUrl } from '../site';
import './home.css';

interface HomeObjectSpec {
  readonly id: BodyId;
  readonly displayName: string;
  readonly category: string;
  readonly summary: string;
  readonly viewHref: string;
  readonly viewLabel: string;
}

const HOME_OBJECTS: readonly HomeObjectSpec[] = [
  {
    id: 'mercury',
    displayName: 'Mercury',
    category: 'Planet',
    summary:
      'Heavily cratered innermost planet with bright ejecta rays and subtle warm-grey regolith.',
    viewHref: '?world=mercury',
    viewLabel: 'Explore Mercury',
  },
  {
    id: 'earth',
    displayName: 'Earth',
    category: 'Planet',
    summary:
      'Procedural continents, oceans, swirling clouds and Rayleigh atmosphere seen from lunar orbit.',
    viewHref: '?world=moon',
    viewLabel: 'View in Moon scene',
  },
  {
    id: 'moon',
    displayName: 'The Moon',
    category: 'Moon of Earth',
    summary:
      'Procedural maria, highlands, multi-scale craters and Earthshine lit at real solar phase.',
    viewHref: '?world=moon',
    viewLabel: 'Explore Moon',
  },
  {
    id: 'mars',
    displayName: 'Mars',
    category: 'Planet',
    summary:
      'Rusty basaltic plains, Valles Marineris, polar caps and a thin dusty limb atmosphere.',
    viewHref: '?world=mars',
    viewLabel: 'Explore Mars',
  },
  {
    id: 'phobos',
    displayName: 'Phobos',
    category: 'Moon of Mars',
    summary: 'Inner triaxial Martian moon scarred by Stickney crater, orbiting close above Mars.',
    viewHref: '?world=mars',
    viewLabel: 'View in Mars scene',
  },
  {
    id: 'deimos',
    displayName: 'Deimos',
    category: 'Moon of Mars',
    summary: 'Outer, smoother triaxial Martian moon blanketed in fine dark regolith.',
    viewHref: '?world=mars',
    viewLabel: 'View in Mars scene',
  },
];

function formatRadius(body: BodyDescriptor): string {
  const { shape } = body;
  switch (shape.kind) {
    case 'sphere':
      return `${shape.radiusKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km radius`;
    case 'oblate':
      return `${shape.equatorialKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km eq. radius`;
    case 'triaxial':
      return `${shape.semiAxesKm.map((v) => v.toFixed(1)).join(' × ')} km semi-axes`;
  }
}

function formatAlbedo(body: BodyDescriptor): string | null {
  if (body.geometricAlbedo === null) return null;
  const { value } = body.geometricAlbedo;
  if (typeof value === 'number') return `Albedo ${value.toFixed(2)}`;
  return `Albedo ${value[0].toFixed(2)}–${value[1].toFixed(2)}`;
}

function appendSourceText(container: HTMLElement, source: string): void {
  const match = /(https:\/\/[^\s,)]+)/.exec(source);
  if (match === null) {
    container.append(document.createTextNode(source));
    return;
  }
  const url = match[1] ?? '';
  const start = match.index;
  if (start > 0) container.append(document.createTextNode(source.slice(0, start)));
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = url;
  container.append(link);
  const rest = source.slice(start + url.length);
  if (rest.length > 0) container.append(document.createTextNode(rest));
}

function renderReferenceCard(item: ReferenceImageEntry): HTMLElement {
  const figure = document.createElement('figure');
  figure.className = 'ref-item';

  const media = document.createElement('div');
  media.className = 'ref-item-media';

  const fullUrl = siteUrl(item.url);
  const link = document.createElement('a');
  link.href = fullUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = `Open full image: ${item.title}`;

  const img = document.createElement('img');
  img.src = fullUrl;
  img.alt = item.title;
  img.loading = 'lazy';
  img.decoding = 'async';
  link.append(img);

  const badge = document.createElement('span');
  badge.className = `ref-kind ref-kind--${item.kind}`;
  badge.textContent = item.kind === 'photograph' ? 'Photograph' : 'Measured';

  media.append(link, badge);

  const caption = document.createElement('figcaption');
  caption.className = 'ref-item-meta';

  const title = document.createElement('p');
  title.className = 'ref-item-title';
  title.textContent = item.title;
  caption.append(title);

  const addRow = (label: string, value: string, allowLink = false): void => {
    if (value.trim() === '') return;
    const row = document.createElement('p');
    row.className = 'ref-item-row';
    const strong = document.createElement('strong');
    strong.textContent = `${label}: `;
    row.append(strong);
    if (allowLink) appendSourceText(row, value);
    else row.append(document.createTextNode(value));
    caption.append(row);
  };

  addRow('Credit', item.credit);
  addRow('Source', item.source, true);
  addRow('Compare with', item.compareWith);
  addRow('Caveats', item.caveats);

  figure.append(media, caption);
  return figure;
}

type FilterMode = 'all' | ReferenceImageKind;

function createReferenceDialog(): {
  readonly element: HTMLDialogElement;
  readonly open: (title: string, items: readonly ReferenceImageEntry[]) => void;
} {
  const dialog = document.createElement('dialog');
  dialog.className = 'ref-dialog';
  dialog.id = 'reference-dialog';
  dialog.setAttribute('aria-labelledby', 'ref-dialog-title');

  const header = document.createElement('div');
  header.className = 'ref-dialog-header';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'ref-dialog-title-group';

  const titleEl = document.createElement('h2');
  titleEl.id = 'ref-dialog-title';
  const countEl = document.createElement('span');
  countEl.className = 'ref-dialog-count';
  titleGroup.append(titleEl, countEl);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ref-close';
  closeBtn.textContent = 'Close';
  closeBtn.addEventListener('click', () => dialog.close());

  header.append(titleGroup, closeBtn);

  const filtersEl = document.createElement('div');
  filtersEl.className = 'ref-dialog-filters';

  const bodyEl = document.createElement('div');
  bodyEl.className = 'ref-dialog-body';

  const gridEl = document.createElement('div');
  gridEl.className = 'ref-grid';
  bodyEl.append(gridEl);

  dialog.append(header, filtersEl, bodyEl);

  // Close when clicking the backdrop outside the dialog box.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  const renderItems = (items: readonly ReferenceImageEntry[], filter: FilterMode): void => {
    const visible = filter === 'all' ? items : items.filter((item) => item.kind === filter);
    gridEl.replaceChildren(...visible.map(renderReferenceCard));
    countEl.textContent = `${visible.length} ${visible.length === 1 ? 'image' : 'images'}`;
  };

  const open = (title: string, items: readonly ReferenceImageEntry[]): void => {
    titleEl.textContent = `${title} — Reference Images`;
    filtersEl.replaceChildren();

    const photoCount = items.filter((i) => i.kind === 'photograph').length;
    const measuredCount = items.filter((i) => i.kind === 'measured').length;

    if (photoCount > 0 && measuredCount > 0) {
      filtersEl.hidden = false;
      const options: readonly { readonly id: FilterMode; readonly label: string }[] = [
        { id: 'all', label: `All (${items.length})` },
        { id: 'photograph', label: `Photographs (${photoCount})` },
        { id: 'measured', label: `Measured renders (${measuredCount})` },
      ];
      const buttons: HTMLButtonElement[] = [];
      for (const option of options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ref-filter';
        btn.textContent = option.label;
        btn.setAttribute('aria-pressed', option.id === 'all' ? 'true' : 'false');
        btn.addEventListener('click', () => {
          for (const b of buttons) b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
          renderItems(items, option.id);
        });
        buttons.push(btn);
        filtersEl.append(btn);
      }
    } else {
      filtersEl.hidden = true;
    }

    renderItems(items, 'all');
    bodyEl.scrollTop = 0;
    dialog.showModal();
  };

  return { element: dialog, open };
}

export function mountHomePage(): void {
  document.documentElement.classList.add('is-home');
  document.body.classList.add('is-home');
  document.title = 'Solar System';

  document.getElementById('app')?.remove();
  const unsupported = document.getElementById('unsupported');
  if (unsupported !== null) unsupported.hidden = true;

  const main = document.createElement('main');
  main.id = 'home';

  const header = document.createElement('header');
  header.className = 'home-header';

  const eyebrow = document.createElement('p');
  eyebrow.className = 'home-eyebrow';
  eyebrow.textContent = 'WebGPU Procedural Atlas';

  const h1 = document.createElement('h1');
  h1.textContent = 'Solar System';

  const intro = document.createElement('p');
  intro.textContent =
    'Interactive solar system worlds rendered procedurally on WebGPU, grounded in real planetary science. Open any body in 3D or inspect the spacecraft and measured reference images used to verify its appearance.';

  header.append(eyebrow, h1, intro);

  const grid = document.createElement('section');
  grid.className = 'home-grid';
  grid.setAttribute('aria-label', 'Solar System objects');

  const refDialog = createReferenceDialog();

  for (const spec of HOME_OBJECTS) {
    const body = getBody(spec.id);
    const references = REFERENCE_GALLERY[spec.id] ?? [];
    const previewItem =
      references.find((item) => item.kind === 'photograph') ?? references[0] ?? null;

    const card = document.createElement('article');
    card.className = 'object-card';
    card.dataset['body'] = spec.id;

    const preview = document.createElement('div');
    preview.className = 'object-preview';
    if (previewItem !== null) {
      const img = document.createElement('img');
      img.src = siteUrl(previewItem.url);
      img.alt = `${spec.displayName} reference preview`;
      img.loading = 'lazy';
      img.decoding = 'async';
      preview.append(img);
    }
    const badge = document.createElement('span');
    badge.className = 'object-badge';
    badge.textContent = spec.category;
    preview.append(badge);

    const content = document.createElement('div');
    content.className = 'object-body';

    const titleRow = document.createElement('div');
    titleRow.className = 'object-title-row';
    const h2 = document.createElement('h2');
    h2.textContent = spec.displayName;
    titleRow.append(h2);

    const summary = document.createElement('p');
    summary.className = 'object-summary';
    summary.textContent = spec.summary;

    const facts = document.createElement('ul');
    facts.className = 'object-facts';
    const radiusLi = document.createElement('li');
    radiusLi.textContent = formatRadius(body);
    facts.append(radiusLi);
    const albedoText = formatAlbedo(body);
    if (albedoText !== null) {
      const albedoLi = document.createElement('li');
      albedoLi.textContent = albedoText;
      facts.append(albedoLi);
    }

    const actions = document.createElement('div');
    actions.className = 'object-actions';

    const viewLink = document.createElement('a');
    viewLink.className = 'btn-primary';
    viewLink.href = spec.viewHref;
    viewLink.textContent = spec.viewLabel;
    actions.append(viewLink);

    const refBtn = document.createElement('button');
    refBtn.type = 'button';
    refBtn.className = 'btn-secondary';
    refBtn.dataset['referencesFor'] = spec.id;
    refBtn.textContent = `Reference images (${references.length})`;
    refBtn.disabled = references.length === 0;
    refBtn.addEventListener('click', () => {
      refDialog.open(spec.displayName, references);
    });
    actions.append(refBtn);

    content.append(titleRow, summary, facts, actions);
    card.append(preview, content);
    grid.append(card);
  }

  main.append(header, grid);
  document.body.append(main, refDialog.element);

  window.__ready = { status: 'ready', worldId: null, viewpointId: null };
  document.documentElement.dataset['ready'] = 'true';
}
