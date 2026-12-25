"use client";
import { Chip } from "@mui/material";
import useTermIcon from "@/components/setIcon";
import { useDispatch, useSelector } from "react-redux";
import { toggleTema, setOpen, setActiveButton } from "@/lib/store/searchSlice";

function TemaChip({ tema, index, selected, onClick }) {
  const iconClass = useTermIcon(tema);
  const className = selected
    ? `!text-white !cursor-pointer !bg-gold font-bold ${
        index > 0 ? 'border border-gold' : ''
      }`
    : `!text-white !cursor-pointer ${
        index === 0 ? '!bg-aegean' : 'fw-semibold !bg-aegean'
      }`;

  return (
    <Chip
      onClick={(e) => onClick(e, tema)}
      icon={<span className={`${iconClass} text-lg !text-white`} />}
      onDelete={selected ? (e) => onClick(e, tema) : undefined}
      deleteIcon={<span className="ph ph-x text-white text-sm" />}
      className={className}
      label={tema}
    />
  );
}

export default function PoemChips({ temas }) {
  const dispatch = useDispatch();
  const { selectedTemas } = useSelector((state) => state.search);

  if (!temas?.length) return null;

  const handleChipClick = (e, tema) => {
    e.stopPropagation();
    e.preventDefault();
    
    dispatch(setOpen(true));
    dispatch(toggleTema(tema));
    dispatch(setActiveButton("search"));
  };

  return (
    <div className="flex flex-wrap justify-center items-center w-full gap-2 my-5">
      {temas.map((tema, index) => (
        <TemaChip
          key={tema}
          tema={tema}
          index={index}
          selected={selectedTemas.includes(tema)}
          onClick={handleChipClick}
        />
      ))}
    </div>
  );
}