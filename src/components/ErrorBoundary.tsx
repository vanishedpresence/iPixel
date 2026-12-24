import { Component, type ErrorInfo, type ReactNode } from 'react';
import { GlassButton, GlassCard } from '@zakisheriff/liquid-glass';
import { RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('iPixel UI ErrorBoundary caught error:', error, info);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen bg-[#09090b] text-neutral-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <GlassCard variant="clear" padding="28px" radius="28px">
            <div className="space-y-4 text-center">
              <h1 className="font-display text-xl font-semibold text-white">
                Something went wrong
              </h1>
              <p className="text-sm text-neutral-400 leading-relaxed">
                {this.state.message}
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <GlassButton
                  type="button"
                  variant="filled"
                  tint="#f4f4f5"
                  icon={<RotateCcw className="h-4 w-4" />}
                  onClick={this.handleRecover}
                >
                  Recover App
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="glass"
                  onClick={() => window.location.reload()}
                >
                  Reload
                </GlassButton>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>
    );
  }
}
