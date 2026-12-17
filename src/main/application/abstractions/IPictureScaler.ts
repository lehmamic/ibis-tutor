export interface IPictureScaler {
  scale(file: string, maxSide: number): Promise<string | null>;
}
