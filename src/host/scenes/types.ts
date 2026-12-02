export type Scene = {
  /** Название для отладки и списка */
  name: string;
  /** Длительность сценки, с (≈3 с; потом ведущий возвращается в покой) */
  duration: number;
  draw(ctx: CanvasRenderingContext2D, t: number): void;
};
