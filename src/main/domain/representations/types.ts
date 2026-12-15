export type Num = number | string;
export type Point = readonly [Num, Num];
export type Text = string;

export type Color = 'ink' | 'muted' | 'accent' | 'mark' | 'paper' | 'soft' | 'none';
export type Heads = 'start' | 'end' | 'both';

export type Loop = { count: Num; as?: string; step?: Point; rotate?: Num };
export type Repeat = Loop | readonly Loop[];

export type Style = { stroke?: Color; fill?: Color; width?: Num; dash?: boolean };

type Common = { if?: string; repeat?: Repeat };

export type TickLabels = { text: Text; if?: string; offset?: Point; size?: Num };

export type DrawBlock = Common &
  (
    | ({ type: 'line'; from: Point; to: Point; heads?: Heads } & Style)
    | ({ type: 'arrow'; from: Point; to: Point; heads?: Heads } & Style)
    | ({
        type: 'ticks';
        from: Point;
        to: Point;
        count: Num;
        length: Num;
        side?: 'both' | 'left' | 'right';
        skip?: string;
        labels?: TickLabels;
      } & Style)
    | ({ type: 'circle'; center: Point; r: Num } & Style)
    | ({ type: 'arc'; center: Point; r: Num; start: Num; end: Num; heads?: Heads } & Style)
    | ({ type: 'arc'; from: Point; to: Point; bend: Num; heads?: Heads } & Style)
    | ({ type: 'rect'; at: Point; size: Point } & Style)
    | ({ type: 'polygon'; points: readonly Point[]; open?: boolean } & Style)
    | ({ type: 'grid'; at: Point; cols: Num; rows: Num; cell: Num; axes?: boolean } & Style)
    | {
        type: 'text';
        at: Point;
        text: Text;
        size?: Num;
        anchor?: 'start' | 'middle' | 'end';
        bold?: boolean;
        color?: Color;
      }
    | { type: 'formula'; at: Point; tex: Text; size?: Num }
    | { type: 'group'; at?: Point; rotate?: Num; scale?: Num; items: readonly DrawBlock[] }
  );

export type GridArea = { at: Point; cols: Num; rows: Num; cell: Num };

export type Shape =
  | { points: readonly Point[]; if?: string; repeat?: Repeat }
  | { rect: { at: Point; size: Point }; if?: string; repeat?: Repeat }
  | { sector: { center: Point; r: Num; start: Num; end: Num }; if?: string; repeat?: Repeat };

export type AnswerBlock = Common & { id: Text; label?: Text; solution?: Text } & (
    | { type: 'input'; at: Point; width?: Num; kind: 'number' | 'fraction'; answer: Num }
    | { type: 'input'; at: Point; width?: Num; kind: 'word'; answer: Text }
    | { type: 'point'; line: { from: Point; to: Point; min: Num; max: Num }; snap: Num; answer: Num }
    | { type: 'point'; grid: GridArea; answer: Point }
    | { type: 'pointer'; center: Point; length: Num; snap: Num; answer: Num; tolerance?: Num; start?: Num }
    | { type: 'regions'; shapes: readonly Shape[]; answer: { ids: readonly Num[] } | { count: Num } }
    | { type: 'segment'; grid: GridArea; answer: { from: Point; to: Point } | { length: Num } }
  );

export type Param =
  | { type: 'number'; min: number; max: number; step?: number }
  | { type: 'numbers'; min: number; max: number; step?: number; count: readonly [number, number] }
  | { type: 'text'; max: number; options?: readonly string[] };

export type RepresentationTemplate = {
  name: string;
  size: readonly [number, number];
  alt: Text;
  params: Readonly<Record<string, Param>>;
  let?: Readonly<Record<string, string>>;
  draw: readonly DrawBlock[];
  answers?: readonly AnswerBlock[];
};

export type ParamValue = number | string | readonly number[];
export type ParamValues = Readonly<Record<string, ParamValue>>;

export type RepresentationSource = { id: string; version: number };

export type Representation = { template: RepresentationTemplate; values: ParamValues; source?: RepresentationSource };

export type CropBox = { x: number; y: number; w: number; h: number };

export type TemplateStatus = 'pending' | 'approved' | 'rejected';

export type TemplateOrigin = { kidId: string; jobId: string; materialId?: string; file?: string };

export type TemplateVersion = {
  version: number;
  status: TemplateStatus;
  template: RepresentationTemplate;
  origin: TemplateOrigin;
  original?: string;
  created: string;
};

export type TemplateEntry = {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  versions: TemplateVersion[];
};

export type LibraryFile = { templates: TemplateEntry[] };

export type XY = readonly [number, number];
export type PrimStyle = { stroke: Color; fill: Color; width: number; dash: boolean };

export type Primitive =
  | { kind: 'line'; from: XY; to: XY; style: PrimStyle }
  | { kind: 'poly'; points: readonly XY[]; closed: boolean; style: PrimStyle }
  | { kind: 'circle'; center: XY; r: number; style: PrimStyle }
  | {
      kind: 'text';
      at: XY;
      text: string;
      size: number;
      anchor: 'start' | 'middle' | 'end';
      bold: boolean;
      color: Color;
    }
  | { kind: 'formula'; at: XY; tex: string; size: number };

export type GridBox = { at: XY; cols: number; rows: number; cell: number };

export type FieldShape =
  | { kind: 'input'; at: XY; width: number; input: 'number' | 'fraction' | 'word' }
  | { kind: 'point-line'; from: XY; to: XY; min: number; max: number; snap: number }
  | { kind: 'point-grid'; grid: GridBox }
  | { kind: 'pointer'; center: XY; length: number; snap: number; start: number }
  | { kind: 'regions'; shapes: readonly (readonly XY[])[] }
  | { kind: 'segment'; grid: GridBox };

export type Expected =
  | { kind: 'number'; value: number }
  | { kind: 'fraction'; value: number }
  | { kind: 'word'; values: readonly string[] }
  | { kind: 'point-line'; value: number }
  | { kind: 'point-grid'; value: XY }
  | { kind: 'pointer'; value: number; tolerance: number }
  | { kind: 'regions-ids'; ids: readonly number[] }
  | { kind: 'regions-count'; count: number }
  | { kind: 'segment-ends'; from: XY; to: XY }
  | { kind: 'segment-length'; length: number };

export type Field = { id: string; label: string; shape: FieldShape; expected: Expected; solution: string };

export type Scene = { size: XY; alt: string; items: readonly Primitive[]; fields: readonly Field[] };

export type FieldAnswer = string | number | readonly number[] | readonly (readonly number[])[];
export type FigureAnswers = Readonly<Record<string, FieldAnswer>>;

export type FieldSolution = string | number | XY | readonly number[] | readonly [XY, XY];

export type KidField = {
  id: string;
  label: string;
  shape: FieldShape;
  required: boolean;
  solution?: FieldSolution;
  text?: string;
};

export type KidScene = { size: XY; alt: string; items: readonly Primitive[]; fields: readonly KidField[] };
