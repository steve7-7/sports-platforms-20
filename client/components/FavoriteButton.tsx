import { Star } from 'lucide-react';
import { useState } from 'react';

interface FavoriteButtonProps {
  matchId: string;
  onToggle?: (isFavorite: boolean) => void;
}

export default function FavoriteButton({ matchId, onToggle }: FavoriteButtonProps) {
  const [favorite, setFavorite] = useState(() => {
    const stored = localStorage.getItem('favoriteMatches');
    if (!stored) return false;
    const ids = JSON.parse(stored);
    return ids.includes(matchId);
  });

  const handleToggle = () => {
    const stored = localStorage.getItem('favoriteMatches');
    let ids = stored ? JSON.parse(stored) : [];

    if (favorite) {
      ids = ids.filter((id: string) => id !== matchId);
    } else {
      ids.push(matchId);
    }

    localStorage.setItem('favoriteMatches', JSON.stringify(ids));
    setFavorite(!favorite);
    onToggle?.(!favorite);
  };

  return (
    <button onClick={handleToggle} className="p-2 hover:bg-[#1e2940] rounded transition">
      <Star
        size={18}
        fill={favorite ? '#facc15' : 'transparent'}
        className={favorite ? 'text-yellow-400' : 'text-slate-500'}
      />
    </button>
  );
}
