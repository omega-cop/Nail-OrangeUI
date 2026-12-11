export const artSize = 1254;
export type Point = readonly [number, number];

export interface Nail {
  outline: string;
  base: Point;
  tip: Point;
  halfWidth: number;
  brushAngle: number;
}

export const nails: readonly Nail[] = [
  {
    outline: 'M234 686C231 655 249 640 282 635C331 628 410 633 468 649Q472 650 472 655L470 708Q470 712 464 713C407 726 334 736 282 733C252 731 237 716 234 686Z',
    base: [234, 684], tip: [471, 680], halfWidth: 65, brushAngle: -158,
  },
  {
    outline: 'M481 600C470 568 460 516 456 469C451 439 452 412 464 397C477 380 506 379 524 389C543 399 547 418 547 447C548 499 543 554 533 599Q532 604 526 604L489 606Q483 607 481 600Z',
    base: [498, 383], tip: [509, 603], halfWidth: 58, brushAngle: -53,
  },
  {
    outline: 'M585 761C580 724 584 662 590 617C596 573 606 544 630 539C659 531 686 545 690 574C696 607 681 650 668 692L642 767Q641 772 635 771L593 766Q585 765 585 761Z',
    base: [653, 538], tip: [614, 766], halfWidth: 67, brushAngle: -57,
  },
  {
    outline: 'M705 846C706 806 724 736 741 687C754 650 766 629 789 628C815 628 833 644 831 669C827 706 801 771 763 854Q760 862 754 860L713 852Q706 851 705 846Z',
    base: [795, 629], tip: [733, 853], halfWidth: 61, brushAngle: -55,
  },
  {
    outline: 'M870 768C895 718 928 672 963 646C980 632 1000 630 1013 643C1032 660 1018 688 995 712C969 738 936 767 909 793Q905 797 901 792L872 774Q868 771 870 768Z',
    base: [995, 637], tip: [885, 785], halfWidth: 57, brushAngle: -43,
  },
];

export function nailAxis({ base, tip }: Nail) {
  const dx = tip[0] - base[0];
  const dy = tip[1] - base[1];
  return { length: Math.hypot(dx, dy), angle: Math.atan2(dy, dx) * 180 / Math.PI - 90 };
}
