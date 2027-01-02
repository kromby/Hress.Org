export const formatCommentCount = (count: number): string => {
  if (count <= 0) {
    return "Engar athugasemdir";
  }

  if (count % 10 === 1 && count % 100 !== 11) {
    return `${count} athugasemd`;
  }

  return `${count} athugasemdir`;
};
