import { getCategoryStyle, getSubcategoryStyle } from '../lib/themeStyles';
import { TrainingCategory, TrainingSubcategory } from '../types';

interface ProgramTagsProps {
  category: TrainingCategory;
  subcategories?: TrainingSubcategory[];
  size?: 'sm' | 'xs';
  className?: string;
}

export default function ProgramTags({
  category,
  subcategories = [],
  size = 'sm',
  className = '',
}: ProgramTagsProps) {
  const categoryStyle = getCategoryStyle(category);
  const sizeClassName = size === 'xs' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1 text-xs';

  return (
    <div className={`flex flex-wrap gap-2 ${className}`.trim()}>
      <span className={`rounded-full font-semibold ${sizeClassName} ${categoryStyle.badgeClassName}`}>
        {categoryStyle.label}
      </span>
      {subcategories.map((subcategory) => {
        const style = getSubcategoryStyle(subcategory);
        return (
          <span key={subcategory} className={`rounded-full font-semibold ${sizeClassName} ${style.badgeClassName}`}>
            {style.label}
          </span>
        );
      })}
    </div>
  );
}
