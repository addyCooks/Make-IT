/** "1 node", "2 nodes", "0 nodes". */
export const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;
