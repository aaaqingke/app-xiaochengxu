// 极简类型声明：避免引入 npm 依赖导致开发者工具编译失败
declare const wx: any;
declare function App<T = any>(options: T): void;
declare function Page<T = any>(options: T): void;
declare function Component<T = any>(options: T): void;
declare function getApp<T = any>(): T;
declare function getCurrentPages(): any[];
declare module '*.json' {
  const value: any;
  export default value;
}
