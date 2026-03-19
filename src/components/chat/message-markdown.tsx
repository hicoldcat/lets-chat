import { cjk } from "@streamdown/cjk";
import { code } from "@streamdown/code";
import { createMathPlugin } from "@streamdown/math";
import { mermaid } from "@streamdown/mermaid";
import { Streamdown } from "streamdown";

const math = createMathPlugin({ singleDollarTextMath: true });

export function MessageMarkdown({
	content,
	isAnimating = false,
}: {
	content: string;
	isAnimating?: boolean;
}) {
	return (
		<div className="markdown-content">
			<Streamdown
				mode="streaming"
				className="text-sm"
				plugins={{ code, math, mermaid, cjk }}
				parseIncompleteMarkdown
				lineNumbers={false}
				isAnimating={isAnimating}
			>
				{content}
			</Streamdown>
		</div>
	);
}
