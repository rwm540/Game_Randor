import React from 'react';
import { Play, RotateCcw, Trophy } from 'lucide-react';
import { formatGameDollars } from '../game/economy';
import { LanguageCode } from '../game/types';
import { t } from '../i18n/translations';
import { HudSnapshot } from './BattlefieldCanvas';

interface PauseModalProps {
  lang: LanguageCode;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  lang,
  onResume,
  onRestart,
  onBackToTitle,
}) => {
  const dict = t(lang);
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/55 p-4">
      <div
        className="w-full max-w-sm p-6 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-4"
        style={{ borderRadius: '8px' }}
      >
        <h2 className="text-2xl font-extrabold text-[#24221C] text-center">{dict.pauseTitle}</h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm border border-[#24221C] cursor-pointer flex items-center justify-center gap-2"
            style={{ borderRadius: '6px' }}
          >
            <Play className="w-4 h-4" />
            <span>{dict.resumeBtn}</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 bg-white hover:bg-[#EDE7DA] text-[#24221C] font-bold text-sm border border-[#24221C] cursor-pointer flex items-center justify-center gap-2"
            style={{ borderRadius: '6px' }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{dict.restartBtn}</span>
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 px-4 text-[#57534E] hover:text-[#24221C] text-xs font-semibold cursor-pointer"
          >
            {dict.backToTitleBtn}
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  lang: LanguageCode;
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onBackToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  lang,
  hud,
  onPlayAgain,
  onBackToTitle,
}) => {
  const dict = t(lang);
  const isVictory = hud.outcome === 'victory';
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#24221C]/60 p-4">
      <div
        className="w-full max-w-md p-6 bg-[#F9F7F2] border-2 border-[#24221C] shadow-[6px_6px_0px_#24221C] flex flex-col gap-4"
        style={{ borderRadius: '8px' }}
      >
        <div className="flex items-center justify-center gap-2">
          <Trophy className={`w-7 h-7 ${isVictory ? 'text-[#15803D]' : 'text-[#B91C1C]'}`} />
          <h2 className="text-2xl font-extrabold text-[#24221C]">
            {isVictory ? dict.victoryTitle : dict.defeatTitle}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-[#24221C]/15 text-center">
          <div>
            <div className="text-[11px] text-[#57534E]">Time</div>
            <div className="text-lg font-bold font-mono-num text-[#24221C]">{hud.elapsedSeconds}s</div>
          </div>
          <div>
            <div className="text-[11px] text-[#57534E]">{dict.enemiesLabel}</div>
            <div className="text-lg font-bold font-mono-num text-[#1D4ED8]">{hud.enemyUnitsDefeated}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#57534E]">{dict.gameDollarsLabel}</div>
            <div className="text-lg font-bold font-mono-num text-[#15803D]" dir="ltr">
              {formatGameDollars(hud.gameDollars, hud.mode)}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full py-3 px-4 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm border border-[#24221C] cursor-pointer"
            style={{ borderRadius: '6px' }}
          >
            {dict.playAgainBtn}
          </button>
          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 px-4 text-xs font-semibold text-[#57534E] hover:text-[#24221C] cursor-pointer"
          >
            {dict.backToTitleBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
