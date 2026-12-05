export const PERSONAL_GROWTH_THEMES = [
  {
    id: 'discipline',
    title: 'La discipline au-delà de la motivation',
    description: 'Avancer par petites habitudes et garder le cap quand l’enthousiasme retombe.',
    focus: 'Explore how steady effort, practice, and small commitments can matter more than temporary motivation. Include a realistic way to apply this idea in everyday life.',
  },
  {
    id: 'resilience',
    title: 'Échouer sans se définir par l’échec',
    description: 'Transformer les revers en apprentissages sans romantiser la souffrance.',
    focus: 'Explore resilience after setbacks without glorifying pain or promising that every hardship is beneficial. Offer a grounded way to learn, recover, and ask for help.',
  },
  {
    id: 'courage',
    title: 'Agir malgré la peur',
    description: 'Faire la différence entre ne plus avoir peur et choisir d’avancer malgré elle.',
    focus: 'Explore courage as taking thoughtful action while fear is still present, not as fearlessness or reckless risk-taking. Give viewers a practical, safe next step.',
  },
  {
    id: 'identity',
    title: 'Construire son identité sans vivre pour le regard des autres',
    description: 'Distinguer ses valeurs personnelles des rôles que l’on croit devoir jouer.',
    focus: 'Explore identity, self-worth, and the tension between external expectations and personal values. Avoid diagnosing viewers; offer reflective questions they can use.',
  },
  {
    id: 'friendship',
    title: 'La force de l’entraide et des liens fiables',
    description: 'Comprendre pourquoi demander de l’aide peut être une force, pas une faiblesse.',
    focus: 'Explore mutual support, friendship, boundaries, and the courage to ask for help. Avoid implying that one person must sacrifice themselves to save everyone else.',
  },
  {
    id: 'purpose',
    title: 'Ambition, sens et équilibre personnel',
    description: 'Poursuivre un objectif important sans laisser toute sa valeur dépendre de la réussite.',
    focus: 'Explore ambition, purpose, and a healthy balance between pursuing a goal and protecting one’s well-being. Do not frame burnout or self-neglect as admirable.',
  },
];

export function findPersonalGrowthTheme(id) {
  return PERSONAL_GROWTH_THEMES.find((theme) => theme.id === String(id || '')) || null;
}
