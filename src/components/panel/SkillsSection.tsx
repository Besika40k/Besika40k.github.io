import { useState } from 'react';
import { skillGroups } from '@/data/skills';
import { spokenLanguages } from '@/data/education';
import { projects } from '@/data/projects';
import { useI18n } from '@/i18n/context';
import { Section } from './Section';
import s from './SkillsSection.module.scss';

/** Projects whose stack names the skill; a version may follow ("ASP.NET Core 8"). */
const projectsUsing = (skill: string) =>
  projects.filter((project) =>
    project.stack.some((item) => item === skill || item.replace(/ [\d.]+$/, '') === skill),
  );

export function SkillsSection({ onOpenProject }: { onOpenProject: (id: string) => void }) {
  const { t, l } = useI18n();
  const [selected, setSelected] = useState<string | null>(null);
  const tiles = [
    ...skillGroups.map((group) => ({ id: group.id, label: l(group.label), items: group.items })),
    {
      id: 'spoken',
      label: t('spokenLanguages'),
      items: spokenLanguages.map((lang) => l(lang.name) + ' ' + l(lang.level)),
    },
  ];

  return (
    <Section id="skills" title={t('skills')}>
      <ul className={s.tiles}>
        {tiles.map((tile) => {
          const open = selected !== null && tile.items.includes(selected);
          return (
            <li key={tile.id} className={s.tile}>
              <h3 className={s.label}>{tile.label}</h3>
              <div className={s.cell}>
                <ul className={s.items}>
                  {tile.items.map((item) => {
                    const count = projectsUsing(item).length;
                    return (
                      <li key={item}>
                        {count === 0 ? (
                          item
                        ) : (
                          <button
                            type="button"
                            className={s.skill}
                            aria-expanded={selected === item}
                            onClick={() => setSelected(selected === item ? null : item)}
                          >
                            {item}
                            <span className={s.count}>{count}</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {open && (
                  <p className={s.used}>
                    <span className={s.branch} aria-hidden="true">
                      └─{' '}
                    </span>
                    {t('projects')}:{' '}
                    {projectsUsing(selected).map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        className={s.project}
                        onClick={() => onOpenProject(project.id)}
                      >
                        {project.title}
                      </button>
                    ))}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
