import { Extension } from "@tiptap/core";
import Suggestion from "@tiptap/suggestion";
import { slashController } from "./slashController";

export const SlashCommands = Extension.create({
  name: "slashCommands",

  addOptions() {
    return {
      suggestion: {
        char: "/",
        startOfLine: false,
        allowSpaces: false,
        command: ({ editor, range, props }: any) => {
          // The selected item handles its own deletion via exec
          props.exec(editor, range);
          slashController.close();
        },
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...this.options.suggestion,
        items: ({ query }: { query: string }) => {
          // unused — the controller filters its own items
          return [{ query }];
        },
        render: () => {
          const getRect = (props: any) => {
            const r = props.clientRect?.();
            if (!r) return null;
            return { top: r.top, left: r.left, bottom: r.bottom };
          };
          return {
            onStart: (props: any) => {
              slashController.start(
                props.editor,
                props.range,
                getRect(props),
                props.query
              );
            },
            onUpdate: (props: any) => {
              slashController.update(props.range, getRect(props), props.query);
            },
            onKeyDown: (props: any) => {
              const e: KeyboardEvent = props.event;
              if (!slashController.state.open) return false;
              if (e.key === "ArrowDown") {
                slashController.move(1);
                return true;
              }
              if (e.key === "ArrowUp") {
                slashController.move(-1);
                return true;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                return slashController.pickCurrent();
              }
              if (e.key === "Escape") {
                slashController.close();
                return true;
              }
              return false;
            },
            onExit: () => {
              slashController.close();
            },
          };
        },
      }),
    ];
  },
});
