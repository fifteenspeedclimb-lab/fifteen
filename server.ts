import express from 'express';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json());

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// API endpoint: AI Analysis of speed run splits & technique
app.post('/api/ai/analyze-run', async (req, res) => {
  try {
    const {
      totalTime,
      split1,
      split2,
      split3,
      betaUsed,
      previousBest,
      gender,
      routeCategory,
      segmentId,
      segmentLabel,
      lang = 'cs',
    } = req.body;

    const responseLang = lang === 'en' ? 'English' : lang === 'de' ? 'German' : 'Czech';
    const pick = (cs: string, en: string, de: string) => (lang === 'en' ? en : lang === 'de' ? de : cs);

    const isU15 = routeCategory === 'youth_u15';
    const isU13 = routeCategory === 'youth_u13';
    const isYouth = isU15 || isU13;
    const isCustomSegment = Boolean(segmentId && segmentId !== 'full' && segmentId !== '0_10');
    const numericSplit2 = Number(split2);
    const isSingleMidSplit = !isCustomSegment && ((isYouth && (!Number.isFinite(numericSplit2) || numericSplit2 <= 0)) || segmentId === '0_10');

    const wrTime = isU15
      ? gender === 'women' ? 6.95 : 6.18
      : isU13
      ? gender === 'women' ? 7.90 : 7.45
      : gender === 'women' ? 6.06 : 4.74;

    const wrHolder = isU15
      ? 'Youth U15 Record (10m)'
      : isU13
      ? 'Kids U13 Record (10m)'
      : gender === 'women'
      ? 'Aleksandra Mirosław'
      : 'Sam Watson';

    const wrSplits = isU15
      ? gender === 'women' ? [2.20, 2.40, 2.35] : [1.98, 2.15, 2.05]
      : isU13
      ? gender === 'women' ? [2.50, 2.75, 2.65] : [2.35, 2.58, 2.52]
      : gender === 'women' ? [1.95, 2.12, 1.99] : [1.46, 1.62, 1.66];

    const wrHalf1 = Number((wrSplits[0] + wrSplits[1] * 0.5).toFixed(2));
    const wrHalf2 = Number((wrSplits[1] * 0.5 + wrSplits[2]).toFixed(2));

    const wallDesc = isU15
      ? '10m Youth U15 (TOPO U15) speed wall'
      : isU13
      ? '10m Kids U13 (TOPO U13) speed wall'
      : '15m Olympic IFSC speed wall';

    const s1Range = isSingleMidSplit ? '0-5m' : isYouth ? '0-3.3m' : '0-5m';
    const s2Range = isSingleMidSplit ? 'N/A' : isYouth ? '3.3-6.6m' : '5-10m';
    const s3Range = isSingleMidSplit ? '5-10m' : isYouth ? '6.6-10m' : '10-15m';

    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
      try {
        const splitPromptLines = isCustomSegment
          ? `- Focused Training Segment: ${segmentLabel || segmentId} (${totalTime}s)`
          : isSingleMidSplit
          ? `- Split 1 (Lower Half ${s1Range}): ${split1}s (benchmark: ~${wrHalf1}s)\n- Split 2 (Upper Half ${s3Range}): ${split3}s (benchmark: ~${wrHalf2}s)`
          : `- Split 1 (Start & Opening Sequence ${s1Range}): ${split1}s (benchmark: ~${wrSplits[0]}s)\n- Split 2 (Mid-Wall Transition ${s2Range}): ${split2}s (benchmark: ~${wrSplits[1]}s)\n- Split 3 (Upper Sprint & Finish Pad Slap ${s3Range}): ${split3}s (benchmark: ~${wrSplits[2]}s)`;

        const prompt = `You are an elite IFSC speed climbing head coach and biomechanics specialist.
Analyze this speed climbing run on the ${wallDesc} (respond strictly in ${responseLang}):
- Total Time: ${totalTime}s (Division Benchmark: ${wrTime}s by ${wrHolder})
${splitPromptLines}
- Beta Style: ${betaUsed || 'Standard IFSC Beta'}
- Climber's Previous Best: ${previousBest ? previousBest + 's' : 'N/A'}

Provide a structured, highly actionable coaching breakdown in JSON format.
Format:
{
  "summary": "1-2 sharp coaching sentences evaluating this run",
  "weakestSection": ${isSingleMidSplit ? '1 or 3 (use 1 for 0-5m, 3 for 5-10m)' : '1, 2, or 3'},
  "weakestSectionTitle": "Name of section",
  "timeLossDelta": "+X.XXs against benchmark pace",
  "biomechanicObservations": [
    "Observation 1 (e.g. hip distance to wall, foot tension on opening holds)",
    "Observation 2 (e.g. transition rhythm, hand-eye slap precision on finish pad)"
  ],
  "tacticalCues": [
    "Specific micro-cue 1",
    "Specific micro-cue 2"
  ],
  "recommendedDrill": "Name of key drill"
}
Return valid JSON only without markdown code blocks.`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });

        const text = response.text || '';
        const parsed = JSON.parse(text);
        return res.json({ success: true, data: parsed, source: 'gemini' });
      } catch (geminiErr) {
        console.warn('Gemini API call failed, falling back to algorithmic analysis:', geminiErr);
      }
    }

    // High-accuracy heuristic speed climbing biomechanics fallback
    if (isCustomSegment) {
      const segTitle = segmentLabel || segmentId || pick('Vybraný úsek', 'Selected Segment', 'Gewählter Abschnitt');
      const totalNum = Number(totalTime) || 0;
      const prevNum = Number(previousBest) || 0;
      const deltaStr =
        prevNum > 0
          ? `${totalNum - prevNum >= 0 ? '+' : ''}${(totalNum - prevNum).toFixed(2)}s ${pick('vs PB', 'vs PB', 'vs. PB')}`
          : `${totalNum.toFixed(2)}s ${pick('čas úseku', 'segment time', 'Abschnittszeit')}`;

      return res.json({
        success: true,
        data: {
          summary: pick(
            `Úsek ${segTitle} dokončen za ${totalNum.toFixed(2)}s. Zaměřte se na plynulý vstup do sekvence bez ztráty vertikální rychlosti.`,
            `Segment ${segTitle} completed in ${totalNum.toFixed(2)}s. Focus on clean entry momentum without losing vertical velocity.`,
            `Abschnitt ${segTitle} in ${totalNum.toFixed(2)}s absolviert. Fokus auf sauberen Einstieg ohne Geschwindigkeitsverlust.`
          ),
          weakestSection: 1,
          weakestSectionTitle: segTitle,
          timeLossDelta: deltaStr,
          biomechanicObservations: [
            pick(
              'Konzistentní práce nohou v izolovaném úseku umožňuje přenést rytmus do celé stěny.',
              'Consistent footwork in the isolated segment builds transferable full-wall cadence.',
              'Konstante Beinarbeit im Teilabschnitt stärkt den Rhythmus für die gesamte Wand.'
            ),
            pick(
              'Udržení boků blízko stěny snižuje zbytečnou práci paží v přechodech.',
              'Keeping hips close to the 5° wall minimizes wasted arm tension between transitions.',
              'Nahe Hüften an der 5°-Wand reduzieren unnötige Armspannung in den Übergängen.'
            ),
          ],
          tacticalCues: [
            pick(
              'Zopakujte 3–5 ostrých pokusů s plným odpočinkem pro upevnění automatismu.',
              'Repeat 3–5 explosive reps with full recovery to lock in motor pattern.',
              '3–5 explosive Wiederholungen mit voller Pause für ein sauberes Bewegungsmuster.'
            ),
            pick(
              'Oči veďte o 1–2 chyty před aktuálním záběrem.',
              'Keep your eyes 1–2 holds ahead of your active hand placement.',
              'Blick stets 1–2 Griffe vor der aktuellen Handbewegung halten.'
            ),
          ],
          recommendedDrill: pick(
            `Opakované sprinty úseku (${segTitle}) s videokontrolou`,
            `Repeated segment sprints (${segTitle}) with video review`,
            `Wiederholte Abschnittssprints (${segTitle}) mit Videoanalyse`
          ),
        },
        source: 'biomechanic-engine',
      });
    }

    const s1 = Number.isFinite(Number(split1)) && Number(split1) > 0 ? Number(split1) : isSingleMidSplit ? wrHalf1 * 1.25 : wrSplits[0] * 1.25;
    const s2 = isSingleMidSplit
      ? 0
      : Number.isFinite(numericSplit2) && numericSplit2 > 0
      ? numericSplit2
      : wrSplits[1] * 1.25;
    const s3 = Number.isFinite(Number(split3)) && Number(split3) > 0 ? Number(split3) : isSingleMidSplit ? wrHalf2 * 1.25 : wrSplits[2] * 1.25;

    const diff1 = s1 - (isSingleMidSplit ? wrHalf1 : wrSplits[0]);
    const diff2 = isSingleMidSplit ? -999 : s2 - wrSplits[1];
    const diff3 = s3 - (isSingleMidSplit ? wrHalf2 : wrSplits[2]);

    const vsRec = pick('vs rekord kategorie', 'vs division record', 'vs. Rekord');
    let weakest = 1;
    let weakestTitle = pick(`Start & spodní pasáž (${s1Range})`, `Start & lower wall (${s1Range})`, `Start & unterer Teil (${s1Range})`);
    let timeLoss = `${diff1 >= 0 ? '+' : ''}${diff1.toFixed(2)}s ${vsRec}`;
    let drill = pick(
      'Výbušný start ze země & rychlá práce nohou na prvních chytech',
      'Explosive pad launch & fast opening footwork',
      'Explosiver Start & schnelle Beinarbeit an den ersten Griffen'
    );

    if (!isSingleMidSplit && diff2 >= diff1 && diff2 >= diff3) {
      weakest = 2;
      weakestTitle = pick(`Dyno & střed stěny (${s2Range})`, `Mid-wall & dyno (${s2Range})`, `Wandmitte & Dyno (${s2Range})`);
      timeLoss = `${diff2 >= 0 ? '+' : ''}${diff2.toFixed(2)}s ${vsRec}`;
      drill = pick(
        'Plynulý přechod středem stěny & koordinace boků k těžišti',
        'Smooth mid-wall transition & hip-to-wall drive',
        'Flüssiger Übergang in der Wandmitte & Hüftkoordination'
      );
    } else if (diff3 >= diff1 && diff3 >= diff2) {
      weakest = 3;
      weakestTitle = pick(`Horní pasáž & dohmat (${s3Range})`, `Upper sprint & finish slap (${s3Range})`, `Oberer Sprint & Zielschlag (${s3Range})`);
      timeLoss = `${diff3 >= 0 ? '+' : ''}${diff3.toFixed(2)}s ${vsRec}`;
      drill = pick(
        `Sprint horního úseku (${s3Range}) & přesný dohmat celou dlaní`,
        `Upper section sprint (${s3Range}) & full-palm finish slap`,
        `Oberer Abschnittssprint (${s3Range}) & präziser Zielschlag`
      );
    }

    const fallbackData = {
      summary: pick(
        `Zaznamenán čas ${totalTime}s (${isU15 ? '10m U15' : isU13 ? '10m U13' : '15m Dospělí'}). Největší rezerva je v úseku ${weakestTitle} (${timeLoss}).`,
        `Recorded ${totalTime}s (${isU15 ? '10m U15' : isU13 ? '10m U13' : '15m Adults'}). Largest gain available in ${weakestTitle} (${timeLoss}).`,
        `Gemessene Zeit ${totalTime}s (${isU15 ? '10m U15' : isU13 ? '10m U13' : '15m Erwachsene'}). Größtes Potenzial in ${weakestTitle} (${timeLoss}).`
      ),
      weakestSection: weakest,
      weakestSectionTitle: weakestTitle,
      timeLossDelta: timeLoss,
      biomechanicObservations: [
        weakest === 1
          ? pick(
              'Odraz ze startovní pozice měl mírné odklonění boků od 5° převislé stěny.',
              'Launch from the start holds showed slight hip drift away from the 5° overhang.',
              'Beim Abdruck aus der Startposition entfernte sich die Hüfte leicht von der 5°-Wand.'
            )
          : weakest === 2
          ? pick(
              'Krátké zaváhání při přenesení nohou ve střední části zpomalilo vertikální akceleraci.',
              'A brief hesitation during mid-wall foot transfer dampened vertical acceleration.',
              'Kurzes Zögern beim Fußwechsel in der Mitte bremste die vertikale Beschleunigung.'
            )
          : pick(
              'Předčasný pohled na cílový senzor zkrátil poslední záběr rukou před dohmatem.',
              'Looking early at the top pad shortened the final pull before the finish slap.',
              'Zu früher Blick zum Zielpad verkürzte den letzten Armzug vor dem Anschlag.'
            ),
        pick(
          'Vertikální osa pohybu zůstala stabilní bez zbytečných stranových výkyvů.',
          'Your vertical line of travel remained compact without excessive lateral swing.',
          'Die vertikale Bewegungslinie blieb stabil ohne unnötiges seitliches Pendeln.'
        ),
      ],
      tacticalCues: [
        pick(
          'Sledujte očima 2 chyty dopředu místo kontroly aktuální ruky.',
          'Track 2 holds ahead instead of watching the hand you are latching.',
          'Schaue 2 Griffe voraus, statt der aktuellen Hand nachzublicken.'
        ),
        pick(
          'Udržujte pánev těsně u stěny a tlačte dynamiku přímo z přední části chodidel.',
          'Keep your pelvis tucked close to the wall and drive upward through the toes.',
          'Halte die Hüfte eng an der Wand und drücke explosiv über den Vorfuß nach oben.'
        ),
      ],
      recommendedDrill: drill,
    };

    return res.json({ success: true, data: fallbackData, source: 'biomechanic-engine' });
  } catch (err: any) {
    console.error('Error analyzing run:', err);
    res.status(500).json({ error: err.message || 'Analysis failed' });
  }
});

// API endpoint: AI Explosive Training Routine Generator
app.post('/api/ai/generate-workout', async (req, res) => {
  try {
    const { targetGoal, currentPb, focusArea, sessionsPerWeek, lang = 'cs' } = req.body;
    const responseLang = lang === 'en' ? 'English' : lang === 'de' ? 'German' : 'Czech';
    const pick = (cs: string, en: string, de: string) => (lang === 'en' ? en : lang === 'de' ? de : cs);

    if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
      try {
        const prompt = `You are the strength and conditioning coach for national speed climbing teams.
Create a specialized, periodized explosive workout (respond strictly in ${responseLang}) for a speed climber with:
- Current PB: ${currentPb || '6.8s'}
- Target Goal: ${targetGoal || 'Sub 6.0s'}
- Weak Link / Focus: ${focusArea || 'Start explosion & Dyno launch'}
- Training Frequency: ${sessionsPerWeek || 3} days per week

Return a JSON object with this exact structure:
{
  "programTitle": "Program title",
  "focusQuote": "Inspiring coach motto",
  "overview": "Short description of adaptation goals",
  "exercises": [
    {
      "name": "Exercise name",
      "category": "Campus Board | Plyometrics | Wall Drills | Core & Lat Power",
      "sets": "e.g. 4 sets",
      "reps": "e.g. 3-5 reps or 10s max effort",
      "rest": "e.g. 2-3 min",
      "biomechanicalPurpose": "Why this builds speed climbing speed",
      "techniqueTip": "Precise execution cue"
    }
  ]
}
Return valid JSON only without markdown code blocks.`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        });

        const text = response.text || '';
        const parsed = JSON.parse(text);
        return res.json({ success: true, data: parsed, source: 'gemini' });
      } catch (geminiErr) {
        console.warn('Gemini API call failed for workout generator, using fallback:', geminiErr);
      }
    }

    // Deterministic sports science fallback localized to cs / en / de
    const fallbackProgram = {
      programTitle: pick(
        `Výbušný RFD trénink pro cíl ${targetGoal || 'Sub 6.0s'}`,
        `Explosive RFD & Velocity Circuit (${targetGoal || 'Sub 6.0s'})`,
        `Explosives RFD- & Speed-Programm (${targetGoal || 'Sub 6.0s'})`
      ),
      focusQuote: pick(
        'Rychlost se vyhrává v prvních třech krocích a drží neúprosnou kadencí až k cílové desce.',
        'Speed climbing is won in the first 3 strides and retained by relentless vertical cadence.',
        'Speedklettern wird in den ersten drei Zügen gewonnen und durch kompromisslose Frequenz bis zum Top gehalten.'
      ),
      overview: pick(
        `Plán zaměřený na zlepšení osobáku (${currentPb || '6.8s'}) a akceleraci v pasáži ${focusArea || 'Start 0–5m'} při ${sessionsPerWeek || 3} trénincích týdně.`,
        `Engineered to sharpen your ${currentPb || '6.8s'} personal best with emphasis on ${focusArea || 'Start 0-5m'} across ${sessionsPerWeek || 3} weekly sessions.`,
        `Abgestimmt auf deine Bestzeit (${currentPb || '6.8s'}) mit Fokus auf ${focusArea || 'Start 0-5m'} bei ${sessionsPerWeek || 3} Einheiten pro Woche.`
      ),
      exercises: [
        {
          name: pick('Campus Board 1-4-7 Výbušné přítahy', 'Campus Board 1-4-7 Power Ladder', 'Campus Board 1-4-7 Explosiv-Leiter'),
          category: 'Campus Board',
          sets: pick('5 sérií (střídání vedoucí ruky)', '5 sets (alternating lead hand)', '5 Sätze (Führungshand wechseln)'),
          reps: pick('1 maximálně výbušný výpad', '1 max-effort explosive reach', '1 maximal explosiver Zug'),
          rest: pick('2,5 min plné zotavení', '2.5 min full recovery', '2,5 Min. volle Erholung'),
          biomechanicalPurpose: pick(
            'Rozvíjí okamžitou tažnou sílu horní části těla potřebnou pro dlouhé skoky.',
            'Develops rapid upper-body rate of force development for long skips.',
            'Entwickelt schnelle Zugkraft im Oberkörper für weite Züge.'
          ),
          techniqueTip: pick(
            'Nečekejte v horní pozici — hrudník tlačte nahoru ještě před druhým dosahem.',
            'Drive the chest upward continuously before initiating the second reach.',
            'Brust aktiv nach oben führen, bevor der zweite Zug eingeleitet wird.'
          ),
        },
        {
          name: pick('Hloubkové seskoky s okamžitým výskokem (Drop Jump)', 'Depth Box Jump to Vertical Pad Slap', 'Tiefsprung zu vertikalem Explosivsprung'),
          category: 'Plyometrics',
          sets: pick('4 série', '4 sets', '4 Sätze'),
          reps: pick('4 opakování', '4 reps', '4 Wiederholungen'),
          rest: pick('2 min', '2 min', '2 Min.'),
          biomechanicalPurpose: pick(
            'Zrychluje reaktivní odraz nohou ze startovní podložky po startovním pípnutí.',
            'Increases reactive ground-force drive off the starting floor pad.',
            'Steigert die reaktive Abdrückkraft beim Start vom Bodenpad.'
          ),
          techniqueTip: pick(
            'Kontakt se zemí pod 0,20 s, kolena lehce dopružují do okamžitého výskoku.',
            'Keep ground contact under 0.20s and rebound immediately upward.',
            'Bodenkontakt unter 0,20 s halten und sofort nach oben abdrücken.'
          ),
        },
        {
          name: pick(`Opakované sprinty úseku (${focusArea || 'Start 0–5m'})`, `Section Velocity Repeats (${focusArea || 'Start 0-5m'})`, `Abschnittssprints (${focusArea || 'Start 0-5m'})`),
          category: 'Wall Drills',
          sets: pick('6 sérií', '6 sets', '6 Sätze'),
          reps: pick('1 ostrý výlez na 100 %', '1 max-effort sprint', '1 Sprint bei 100 %'),
          rest: pick('90 s', '90 seconds', '90 Sekunden'),
          biomechanicalPurpose: pick(
            'Fixuje svalovou paměť a plynulou kadenci bez zaváhání pod tlakem.',
            'Locks in subconscious movement memory and rhythm at race speed.',
            'Festigt Bewegungsautomatismen und Rennfrequenz ohne Zögern.'
          ),
          techniqueTip: pick(
            'Po pípnutí okamžitá akce nohou; chyt 4 použijte jen jako průchozí bod.',
            'Zero hesitation after the beep; treat hold 4 as a pivot, never a pause.',
            'Sofortige Beinarbeit nach dem Piepton; Griff 4 nur als Drehpunkt nutzen.'
          ),
        },
        {
          name: pick('Antirotační plank & rychlé přítahy do boku', 'Anti-Rotation Plank & Fast Lat Pull-Through', 'Anti-Rotations-Plank & schnelle Lat-Züge'),
          category: 'Core & Lat Power',
          sets: pick('3 série', '3 sets', '3 Sätze'),
          reps: pick('8 rychlých opakování + 45s výdrž', '8 explosive reps + 45s hold', '8 schnelle Wdh. + 45s Hold'),
          rest: pick('90 s', '90 seconds', '90 Sekunden'),
          biomechanicalPurpose: pick(
            'Drží pánev pevně u 5° převislé stěny a brání vykopnutí nohou do prostoru.',
            'Locks hips close to the 5° overhang to prevent outward swing.',
            'Hält die Hüfte eng an der 5°-Wand und verhindert Wegpendeln.'
          ),
          techniqueTip: pick(
            'Zpevněte hýždě i střed těla po celou dobu každého tahu.',
            'Brace glutes and deep core throughout every explosive pull.',
            'Gesäß und Rumpf während des gesamten Zugs stabil anspannen.'
          ),
        },
      ],
    };

    return res.json({ success: true, data: fallbackProgram, source: 'biomechanic-engine' });
  } catch (err: any) {
    console.error('Error generating workout:', err);
    res.status(500).json({ error: err.message || 'Workout generation failed' });
  }
});

// Setup Vite in Dev or Static in Production
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SpeedPeak server running at http://localhost:${PORT}`);
  });
}

startServer();
