export interface SampleNoteSet {
  id: 'biology' | 'history';
  label: string;
  subject: string;
  title: string;
  notes: string;
}

export const SAMPLE_NOTES: SampleNoteSet[] = [
  {
    id: 'biology',
    label: 'AP Biology',
    subject: 'Biology',
    title: 'Cellular Respiration (Messy Class Notes)',
    notes: `cell resp ch 7 - mr. patel lecture 10/14
big idea: cells break down glucose (C6H12O6) + O2 -> CO2 + H2O + ATP (~30-32 ATP total in eukaryotes)
NOTE: redox rxns! LEO says GER -> lose e- oxidation, gain e- reduction. glucose oxidized, O2 reduced.

3 main stages (memorize WHERE they happen!!):
1. glycolysis - cytoplasm (anaerobic! no O2 needed)
   - splits 1 glucose (6C) into 2 pyruvate (3C)
   - net gain: 2 ATP (substrate-level phosphorylation) + 2 NADH
   - investment phase uses 2 ATP, payoff makes 4 ATP

2. pyruvate oxidation + citric acid cycle (krebs) - mitochondrial matrix
   - pyruvate -> acetyl-CoA (2C), releases CO2 + makes NADH
   - krebs runs twice per glucose!
   - total from 2 turns: 2 ATP, 6 NADH, 2 FADH2, 4 CO2 released
   - remember oxaloacetate (4C) combines w/ acetyl-CoA -> citrate (6C)

3. oxidative phosphorylation (ETC + chemiosmosis) - inner mitochondrial membrane (cristae)
   - NADH and FADH2 drop off high-energy e- to protein complexes
   - energy pumps H+ protons into intermembrane space -> proton gradient (proton-motive force)
   - O2 is FINAL electron acceptor!! combines w/ H+ and e- to make H2O. (no O2 = ETC backs up!)
   - ATP synthase lets H+ flow back into matrix, spins like a turbine -> makes ~26-28 ATP

fermentation if no O2: keeps glycolysis going by regenerating NAD+
- lactic acid ferm (muscle cells -> soreness myth, actually lactate)
- alcohol ferm (yeast -> ethanol + CO2, bread rises)
EXAM TIP: contrast substrate-level vs oxidative phosphorylation!`,
  },
  {
    id: 'history',
    label: 'World History',
    subject: 'History',
    title: 'Causes of World War I (M.A.I.N.)',
    notes: `WWI origins review sheet - quiz friday!!
remember acronym M.A.I.N. (long-term causes before 1914)

M = Militarism
- European powers built massive armies & navies, arms race esp. Britain vs Germany (Dreadnought battleships)
- military leaders gained political power; war seen as glorifying/inevitable
- Schlieffen Plan: Germany's plan to knock out France quickly via Belgium before Russia mobilized (risked two-front war)

A = Alliances
- meant to deter war, actually pulled everyone in like dominoes
- Triple Entente: Britain, France, Russia (became Allies)
- Triple Alliance: Germany, Austria-Hungary, Italy (note: Italy switched sides in 1915, Ottoman Empire joined Central Powers)

I = Imperialism
- Scramble for Africa & Asia created fierce competition for colonies/raw materials
- Moroccan crises (1905, 1911) nearly sparked war between Germany and France/Britain

N = Nationalism
- intense pride in nation + desire for self-determination among ethnic groups
- Balkans = "powder keg of Europe" (Serbia wanted Slavic unity, threatened multi-ethnic Austria-Hungary)

SPARK (short-term trigger): June 28, 1914 - Archduke Franz Ferdinand (heir to Austria-Hungary) assassinated in Sarajevo by Gavrilo Princip (Black Hand, Serbian nationalist)
July Crisis dominoes:
- Austria-Hungary issued ultimatum to Serbia (with Germany's "blank check" support) -> declared war July 28
- Russia mobilized to protect Serbia -> Germany declared war on Russia & France -> invaded neutral Belgium -> Britain declared war on Germany (Aug 4, 1914)

key distinction for essay: distinguish underlying structural tensions (MAIN) from the immediate trigger (Sarajevo assassination).`,
  },
];
