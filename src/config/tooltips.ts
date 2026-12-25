export interface TooltipRegistry {
  printSavePdf: string;
  rateStar: string;
  surpriseMe: string;
  mealDragOrEdit: string;
}

export const TOOLTIPS: TooltipRegistry = {
  printSavePdf: "In printer destination, choose 'Save as PDF'",
  rateStar: "Select star rating",
  surpriseMe: "Pick a random recipe",
  mealDragOrEdit: "Drag to move to another day or slot, or click to edit"
};
