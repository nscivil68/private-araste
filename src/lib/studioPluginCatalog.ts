import type { CmsBlockType, StudioPlugin } from '../shared/types';
import { STUDIO_PRO_WIDGET_CATALOG } from './studioProCatalog';

const now = '2026-01-01T00:00:00.000Z';

export const BUILTIN_STUDIO_PLUGINS: StudioPlugin[] = [
  {
    id: 'arasteh-core-widgets',
    name: 'المان‌های پایه آراسته',
    version: '1.0.0',
    description: 'کانتینر، متن، تصویر، دکمه، کارت و بلوک‌های پایه صفحه‌ساز.',
    author: 'تیم آراسته',
    status: 'active',
    permissions: ['content.read', 'content.write', 'media.read'],
    widgetTypes: [
      'CustomContainerBlock',
      'CustomSpacerBlock',
      'CustomDividerBlock',
      'CustomHeadingBlock',
      'CustomTextBlock',
      'CustomImageBlock',
      'CustomButtonBlock',
      'CustomIconBoxBlock',
      'CustomCardBlock',
      'CustomPricingCardBlock',
      'CustomTestimonialBlock',
      'CustomBannerBlock',
      'CustomSplitBlock',
      'CustomFeatureGridBlock',
      'CustomStatsBlock',
      'CustomCtaBlock',
      'CustomFaqBlock',
      'CustomNoticeBlock',
    ],
    installedAt: now,
    updatedAt: now,
  },
  {
    id: 'arasteh-pro-widgets',
    name: 'المان‌های حرفه‌ای آراسته',
    version: '1.0.0',
    description: 'فرم، گالری، اسلایدر، تب، ویدیو، Loop و ابزارهای حرفه‌ای بدون کدنویسی.',
    author: 'تیم آراسته',
    status: 'active',
    permissions: ['content.read', 'content.write', 'media.read', 'forms.submit'],
    widgetTypes: STUDIO_PRO_WIDGET_CATALOG.map((item) => item.type),
    installedAt: now,
    updatedAt: now,
  },
  {
    id: 'arasteh-dynamic-content',
    name: 'محتوای پویا و Theme Builder',
    version: '1.0.0',
    description: 'Dynamic Tags، قالب‌های سراسری و شرط نمایش بر اساس نقش مخاطب.',
    author: 'تیم آراسته',
    status: 'active',
    permissions: ['content.read'],
    widgetTypes: [],
    installedAt: now,
    updatedAt: now,
  },
];

export function mergeStudioPlugins(saved?: StudioPlugin[]): StudioPlugin[] {
  const byId = new Map(BUILTIN_STUDIO_PLUGINS.map((plugin) => [plugin.id, plugin]));
  for (const plugin of saved || []) {
    if (!plugin || typeof plugin.id !== 'string' || !byId.has(plugin.id)) continue;
    const base = byId.get(plugin.id)!;
    byId.set(plugin.id, {
      ...base,
      status: plugin.status === 'inactive' ? 'inactive' : plugin.status === 'error' ? 'error' : 'active',
      updatedAt: typeof plugin.updatedAt === 'string' ? plugin.updatedAt : base.updatedAt,
    });
  }
  return Array.from(byId.values());
}

export function activePluginWidgetTypes(plugins?: StudioPlugin[]): Set<CmsBlockType> {
  const active = new Set<CmsBlockType>();
  for (const plugin of mergeStudioPlugins(plugins)) {
    if (plugin.status !== 'active') continue;
    for (const type of plugin.widgetTypes) active.add(type);
  }
  return active;
}

export function isBuiltinStudioPlugin(id: string): boolean {
  return BUILTIN_STUDIO_PLUGINS.some((plugin) => plugin.id === id);
}
