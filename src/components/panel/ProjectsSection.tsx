import { useEffect, useRef, useState } from 'react';
import { LayoutGroup, motion } from 'motion/react';
import { projectCategories, projects } from '@/data/projects';
import type { ProjectFilter } from '@/data/types';
import { useI18n } from '@/i18n/context';
import { ProjectCard } from './ProjectCard';
import { Section } from './Section';
import s from './ProjectsSection.module.scss';

interface ProjectsSectionProps {
  filter: ProjectFilter;
  onFilterChange: (filter: ProjectFilter) => void;
  openId: string | null;
  onToggle: (id: string) => void;
}

export function ProjectsSection({
  filter,
  onFilterChange,
  openId,
  onToggle,
}: ProjectsSectionProps) {
  const { t, l } = useI18n();
  const gridRef = useRef<HTMLUListElement>(null);
  const [columns, setColumns] = useState(1);
  useEffect(() => {
    const grid = gridRef.current!;
    const observer = new ResizeObserver(() =>
      setColumns(getComputedStyle(grid).gridTemplateColumns.split(' ').length),
    );
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  const shown = filter === 'all' ? projects : projects.filter((p) => p.category === filter);
  // An open card fills its row, so it goes ahead of its row-mates and stays put on screen.
  const openIndex = shown.findIndex((p) => p.id === openId);
  const visible = [...shown];
  if (openIndex > 0) {
    visible.splice(openIndex, 1);
    visible.splice(openIndex - (openIndex % columns), 0, shown[openIndex]);
  }
  const filters = [
    { id: 'all' as const, label: t('allProjects'), count: projects.length },
    ...projectCategories.map((cat) => ({
      id: cat.id,
      label: l(cat.label),
      count: projects.filter((p) => p.category === cat.id).length,
    })),
  ];

  return (
    <Section id="projects" title={t('projects')}>
      <div className={s.filters} role="group" aria-label={t('projects')}>
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            className={s.filter}
            aria-pressed={filter === item.id}
            onClick={() => onFilterChange(item.id)}
          >
            {item.label}
            <span className={s.count}>{item.count}</span>
          </button>
        ))}
      </div>

      <LayoutGroup id="projects">
        <ul ref={gridRef} className={s.grid}>
          {visible.map((project) => (
            // Cards glide to their new places when one opens or the filter changes.
            <motion.li
              key={project.id}
              className={s.cell}
              data-open={openId === project.id || undefined}
              layout="position"
              layoutDependency={`${filter} ${openId}`}
              transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}
            >
              <ProjectCard
                project={project}
                open={openId === project.id}
                onToggle={() => onToggle(project.id)}
              />
            </motion.li>
          ))}
        </ul>
      </LayoutGroup>
    </Section>
  );
}
