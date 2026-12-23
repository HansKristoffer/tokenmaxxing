/** `import … with { type: "text" }` of a shell script. Bun knows it from 1.5 on, an older Bun's `bun check` doesn't. */
declare module "*.sh" {
  const text: string;
  export default text;
}
